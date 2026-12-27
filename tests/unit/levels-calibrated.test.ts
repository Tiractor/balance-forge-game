import { readFileSync } from "node:fs";
import { join } from "node:path";
import { LEVELS, getLevelById } from "@/data/levels";
import {
  type LevelConfiguration,
  createInitialConfiguration,
} from "@/domain/evaluator/configuration";
import { type StarCount, evaluateLevel } from "@/domain/evaluator/evaluator";
import type { TestAllocation } from "@/domain/evaluator/test-plan";
import { runLevelSimulation } from "@/domain/simulation/level-request";
import { fraction, seed } from "@/domain/types/brands";
import type { StatKey, UnitStats } from "@/domain/types/units";
import { describe, expect, it } from "vitest";

interface CalibrationTaskReport {
  minCost?: number;
  bestConfig?: Record<string, Record<StatKey, number>>;
  bestStars: number;
  initialStars: number;
  bestAllocation?: TestAllocation;
  twoAllocation?: TestAllocation;
  oneAllocation?: TestAllocation;
}

interface CalibrationReportEntry {
  stars?: number;
  initialStars?: number;
  main?: CalibrationTaskReport;
  tasks?: Record<string, CalibrationTaskReport>;
}

const REPORT_PATH = join(process.cwd(), "tests", "golden", "calibration-report.json");

const LEVEL9_OPTIONS = {
  gaCompleted: true,
  manualValidated: true,
  gaValidated: true,
  solutionSelected: true,
};

function toStats(raw: Record<StatKey, number>): UnitStats {
  return {
    hp: raw.hp,
    attack: raw.attack,
    defense: raw.defense,
    speed: raw.speed,
    armorPenetration: fraction(raw.armorPenetration),
  };
}

function toTaskConfig(raw: Record<string, Record<StatKey, number>>): Record<string, UnitStats> {
  const config: Record<string, UnitStats> = {};
  for (const [unitId, stats] of Object.entries(raw)) {
    config[unitId] = toStats(stats);
  }
  return config;
}

describe("калиброванные эталонные решения достижимы в TS-симуляторе", () => {
  const report = JSON.parse(readFileSync(REPORT_PATH, "utf8")) as {
    levels: Record<string, CalibrationReportEntry>;
  };

  for (const level of LEVELS) {
    it(`${level.levelId}: эталонная конфигурация даёт 3★`, () => {
      const entry = report.levels[level.levelId];
      expect(entry, `нет записи калибровки для ${level.levelId}`).toBeDefined();
      if (!entry) return;

      let configuration: LevelConfiguration;
      let allocation: TestAllocation | undefined;
      if (level.levelId === "level-07") {
        // v0.3: уровень 7 не имеет редактируемых параметров; эталон — распределение QA Credits.
        configuration = createInitialConfiguration(level);
        expect(entry.main?.bestAllocation, "нет bestAllocation для level-07").toBeDefined();
        allocation = entry.main?.bestAllocation;
      } else if (entry.tasks && Object.keys(entry.tasks).length > 0) {
        configuration = {};
        for (const task of level.tasks) {
          const taskReport = entry.tasks[task.taskId];
          expect(taskReport?.bestConfig, `нет bestConfig для ${task.taskId}`).toBeDefined();
          if (!taskReport?.bestConfig) return;
          configuration[task.taskId] = toTaskConfig(taskReport.bestConfig);
        }
      } else {
        expect(entry.main?.bestConfig, "нет main.bestConfig").toBeDefined();
        if (!entry.main?.bestConfig) return;
        configuration = { [level.tasks[0].taskId]: toTaskConfig(entry.main.bestConfig) };
      }

      const simulations = level.simulation.evaluationCount;
      const results = runLevelSimulation(
        level,
        configuration,
        simulations,
        seed(level.simulation.evaluationSeed),
        allocation ? { testAllocation: allocation } : {},
      );
      const evaluation = evaluateLevel(
        level,
        configuration,
        results,
        level.levelId === "level-09" ? LEVEL9_OPTIONS : {},
      );
      expect(
        evaluation.stars,
        JSON.stringify(
          evaluation.tasks.map((task) => ({
            taskId: task.taskId,
            stars: task.stars,
            blocking: task.blocking.map((check) => `${check.label}: ${check.passed}`),
            failed: task.failedChecks.map(
              (check) => `${check.label}: ${check.actual} vs ${check.target}`,
            ),
          })),
        ),
      ).toBe(3);
      for (const task of evaluation.tasks) {
        expect(task.blockingPassed, `блокирующие ограничения ${task.taskId}`).toBe(true);
      }
    });
  }

  it("исходные конфигурации уровней 1–6, 8, 10 не дают 3★", () => {
    for (const level of LEVELS) {
      if (level.levelId === "level-07" || level.levelId === "level-09") continue;
      const configuration = createInitialConfiguration(level);
      const results = runLevelSimulation(
        level,
        configuration,
        level.simulation.evaluationCount,
        seed(level.simulation.evaluationSeed),
      );
      const evaluation = evaluateLevel(level, configuration, results, { gaCompleted: false });
      const stars: StarCount = evaluation.stars;
      expect(
        stars,
        `${level.levelId}: исходная конфигурация не должна быть идеальной`,
      ).toBeLessThan(3);
    }
  });

  it("уровень 7: распределения 1★ / 2★ / 3★ достижимы", () => {
    const level = getLevelById("level-07");
    const entry = report.levels["level-07"]?.main;
    expect(entry, "нет записи level-07").toBeDefined();
    if (!entry) return;
    const configuration = createInitialConfiguration(level);
    const cases: Array<{ allocation: TestAllocation | undefined; stars: StarCount }> = [
      { allocation: entry.oneAllocation, stars: 1 },
      { allocation: entry.twoAllocation, stars: 2 },
      { allocation: entry.bestAllocation, stars: 3 },
    ];
    for (const item of cases) {
      expect(item.allocation, "нет распределения").toBeDefined();
      if (!item.allocation) return;
      const results = runLevelSimulation(
        level,
        configuration,
        level.simulation.evaluationCount,
        seed(level.simulation.evaluationSeed),
        { testAllocation: item.allocation },
      );
      const evaluation = evaluateLevel(level, configuration, results);
      expect(evaluation.stars, `allocation ${JSON.stringify(item.allocation)}`).toBe(item.stars);
    }
  });

  it("уровень 10: блокирующие ограничения выпуска работают как отдельные проверки", () => {
    const level = getLevelById("level-10");
    const entry = report.levels["level-10"]?.main;
    expect(entry?.bestConfig, "нет bestConfig level-10").toBeDefined();
    if (!entry?.bestConfig) return;
    const configuration = {
      [level.tasks[0].taskId]: toTaskConfig(entry.bestConfig),
    };
    const results = runLevelSimulation(
      level,
      configuration,
      level.simulation.evaluationCount,
      seed(level.simulation.evaluationSeed),
    );
    const evaluation = evaluateLevel(level, configuration, results);
    expect(evaluation.tasks[0].blocking.length).toBeGreaterThanOrEqual(3);
    expect(evaluation.tasks[0].blockingPassed).toBe(true);
  });
});
