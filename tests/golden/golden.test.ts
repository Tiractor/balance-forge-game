import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { getLevelById } from "@/data/levels";
import { type ScenarioOutcome, runScenario } from "@/domain/simulation/engine";
import { type TaskConfiguration, resolveTaskScenarios } from "@/domain/simulation/scenarios";
import { fraction, seed } from "@/domain/types/brands";
import type { PassiveAbility, StatKey, UnitStats } from "@/domain/types/units";
import { describe, expect, it } from "vitest";

const GOLDEN_DIR = join(process.cwd(), "tests", "golden");

interface GoldenResult {
  totalSimulations: number;
  wins: number;
  losses: number;
  draws: number;
  winRate: number;
  lossRate: number;
  drawRate: number;
  averageRounds: number;
  averageTtk: number;
  averageDamage: number;
  standardDeviation: number;
  confidenceIntervalLower: number;
  confidenceIntervalUpper: number;
  seed: number;
}

interface GoldenScenario {
  scenarioId: string;
  kind: "duel" | "dummy" | "turret";
  result: GoldenResult;
  averageHitsToDefeat: number;
}

interface GoldenTask {
  taskId: string;
  configuration: Record<string, Record<StatKey, number>>;
  scenarios: GoldenScenario[];
}

interface LevelGolden {
  levelId: string;
  seed: number;
  simulations: number;
  rRange: [number, number];
  tasks: GoldenTask[];
}

interface PassiveRawUnit {
  id: string;
  stats: Record<StatKey, number>;
  passiveAbility: PassiveAbility;
}

interface PassivesGolden {
  levelId: string;
  seed: number;
  simulations: number;
  scenarios: Array<{
    scenarioId: string;
    kind: "duel" | "dummy" | "turret";
    rRange: [number, number];
    a: PassiveRawUnit;
    b: PassiveRawUnit;
    result: GoldenResult;
    averageHitsToDefeat: number;
  }>;
}

function normalizeConfig(raw: Record<string, Record<StatKey, number>>): TaskConfiguration {
  const config: TaskConfiguration = {};
  for (const [unitId, stats] of Object.entries(raw)) {
    config[unitId] = {
      hp: stats.hp,
      attack: stats.attack,
      defense: stats.defense,
      speed: stats.speed,
      armorPenetration: fraction(stats.armorPenetration),
    };
  }
  return config;
}

function expectOutcomeMatches(actual: ScenarioOutcome, expected: GoldenScenario): void {
  expect(actual.scenarioId).toBe(expected.scenarioId);
  expect(actual.kind).toBe(expected.kind);
  // Обе структуры — плоские поля SimulationResult; для новых полей v0.3 (карты/гистограмма) нужен deep-equal.
  const actualRecord = actual.result as unknown as Record<string, unknown>;
  const expectedRecord = expected.result as unknown as Record<string, unknown>;
  for (const key of Object.keys(expectedRecord)) {
    expect(actualRecord[key], `${expected.scenarioId}.${key}`).toEqual(expectedRecord[key]);
  }
  expect(actual.averageHitsToDefeat).toBe(expected.averageHitsToDefeat);
}

function toCombatUnit(raw: PassiveRawUnit): {
  id: string;
  stats: UnitStats;
  passiveAbility: PassiveAbility;
} {
  return {
    id: raw.id,
    stats: {
      hp: raw.stats.hp,
      attack: raw.stats.attack,
      defense: raw.stats.defense,
      speed: raw.stats.speed,
      armorPenetration: fraction(raw.stats.armorPenetration),
    },
    passiveAbility: raw.passiveAbility,
  };
}

describe("golden-векторы: побитовое совпадение TS ↔ Python (NumPy)", () => {
  const levelFiles = readdirSync(GOLDEN_DIR)
    .filter((name) => /^level-\d{2}\.json$/.test(name))
    .sort();

  it("найдены golden-файлы для всех 10 уровней", () => {
    expect(levelFiles).toHaveLength(10);
  });

  for (const file of levelFiles) {
    it(`уровень ${file}`, () => {
      const golden = JSON.parse(readFileSync(join(GOLDEN_DIR, file), "utf8")) as LevelGolden;
      const level = getLevelById(golden.levelId);
      expect(golden.rRange).toEqual(level.simulation.rRange);
      expect(golden.tasks).toHaveLength(level.tasks.length);

      for (const goldenTask of golden.tasks) {
        const task = level.tasks.find((item) => item.taskId === goldenTask.taskId);
        expect(task, `задача ${goldenTask.taskId}`).toBeDefined();
        if (!task) continue;
        const config = normalizeConfig(goldenTask.configuration);
        const scenarios = resolveTaskScenarios(task, config);
        expect(scenarios.map((item) => item.scenarioId)).toEqual(
          goldenTask.scenarios.map((item) => item.scenarioId),
        );
        for (const scenario of scenarios) {
          const goldenScenario = goldenTask.scenarios.find(
            (item) => item.scenarioId === scenario.scenarioId,
          );
          expect(goldenScenario, `сценарий ${scenario.scenarioId}`).toBeDefined();
          if (!goldenScenario) continue;
          const outcome = runScenario(scenario, {
            levelId: level.levelId,
            seed: seed(golden.seed),
            rRange: [golden.rRange[0], golden.rRange[1]],
            simulations: golden.simulations,
          });
          expectOutcomeMatches(outcome, goldenScenario);
        }
      }
    });
  }

  it("passives.json: Combo, Fortify, широкая случайность", () => {
    const golden = JSON.parse(
      readFileSync(join(GOLDEN_DIR, "passives.json"), "utf8"),
    ) as PassivesGolden;
    for (const item of golden.scenarios) {
      const outcome = runScenario(
        {
          scenarioId: item.scenarioId,
          kind: item.kind,
          a: toCombatUnit(item.a),
          b: toCombatUnit(item.b),
        },
        {
          levelId: golden.levelId,
          seed: seed(golden.seed),
          rRange: [item.rRange[0], item.rRange[1]],
          simulations: golden.simulations,
        },
      );
      expectOutcomeMatches(outcome, item);
    }
  });
});
