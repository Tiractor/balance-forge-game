import { LEVEL_IDS, getLevelById } from "@/data/levels";
import { evaluateCheck } from "@/domain/evaluator/checks";
import {
  computeTaskCost,
  createInitialConfiguration,
  validateTaskConfiguration,
} from "@/domain/evaluator/configuration";
import { type StarCount, evaluateLevel, evaluateTask } from "@/domain/evaluator/evaluator";
import {
  ACHIEVEMENTS,
  computeAchievements,
  isLevelUnlocked,
  totalStars,
  xpForNewStars,
  xpForStars,
} from "@/domain/evaluator/progression";
import { runLevelSimulation } from "@/domain/simulation/level-request";
import type { TaskConfiguration } from "@/domain/simulation/scenarios";
import { fraction, seed } from "@/domain/types/brands";
import { describe, expect, it } from "vitest";

describe("стоимость и валидация конфигурации", () => {
  it("уровень 4: тестовый вариант HP=100, ATK=17, DEF=8 имеет стоимость 2", () => {
    const level = getLevelById("level-04");
    const config = createInitialConfiguration(level);
    const task = level.tasks[0];
    const taskConfig = config[task.taskId];
    taskConfig.enemy.attack = 17;
    expect(computeTaskCost(task, taskConfig)).toBe(2);
    expect(validateTaskConfiguration(task, taskConfig)).toEqual([]);
  });

  it("стоимость нестандартного шага PEN: 0.10 -> 0.25 стоит 3", () => {
    const level = getLevelById("level-05");
    const task = level.tasks.find((item) => item.taskId === "arcanist")!;
    const taskConfig = createInitialConfiguration(level).arcanist;
    taskConfig.arcanist.armorPenetration = fraction(0.25);
    expect(computeTaskCost(task, taskConfig)).toBe(3);
  });

  it("валидация ловит превышение диапазона и изменение заблокированного стата", () => {
    const level = getLevelById("level-01");
    const task = level.tasks[0];
    const taskConfig = createInitialConfiguration(level).main;
    taskConfig.enemy.attack = 30;
    taskConfig.player.attack = 20;
    const errors = validateTaskConfiguration(task, taskConfig);
    expect(errors.length).toBeGreaterThanOrEqual(2);
  });
});

describe("декларативные проверки", () => {
  const config: TaskConfiguration = {
    guardian: {
      hp: 130,
      attack: 16,
      defense: 8,
      speed: 8,
      armorPenetration: fraction(0),
    },
    duelist: {
      hp: 95,
      attack: 22,
      defense: 6,
      speed: 13,
      armorPenetration: fraction(0),
    },
  };
  const ctx = {
    metrics: { wr: 0.6, dr: 0, ciWidth: 0.061, objective: 0.1, gaCompleted: 1 },
    config,
    cost: 2,
    patchSlots: 1,
    references: { minCost: 2, jReference: 0.0716 },
    objective: 0.1,
  };

  it("граничные значения range включительно", () => {
    expect(
      evaluateCheck({ type: "range", metric: "wr", min: 0.55, max: 0.65, label: "WR" }, ctx).passed,
    ).toBe(true);
    expect(
      evaluateCheck({ type: "range", metric: "wr", min: 0.61, max: 0.65, label: "WR" }, ctx).passed,
    ).toBe(false);
  });

  it("atMost, costWithinReference, objectiveWithinReference", () => {
    expect(
      evaluateCheck({ type: "atMost", metric: "ciWidth", value: 0.07, label: "CI" }, ctx).passed,
    ).toBe(true);
    expect(
      evaluateCheck({ type: "costWithinReference", key: "minCost", label: "C" }, ctx).passed,
    ).toBe(true);
    expect(
      evaluateCheck(
        { type: "objectiveWithinReference", epsilon: 0.05, label: "J" },
        { ...ctx, objective: 0.2 },
      ).passed,
    ).toBe(false);
  });

  it("ролевые ограничения и equals", () => {
    expect(
      evaluateCheck(
        {
          type: "unitStatGreater",
          unitA: "guardian",
          stat: "hp",
          unitB: "duelist",
          label: "HP",
        },
        ctx,
      ).passed,
    ).toBe(true);
    expect(
      evaluateCheck({ type: "equals", metric: "gaCompleted", value: 1, label: "GA" }, ctx).passed,
    ).toBe(true);
  });
});

describe("оценка уровня", () => {
  it("исходная конфигурация уровня 1 не даёт звёзд", () => {
    const level = getLevelById("level-01");
    const configuration = createInitialConfiguration(level);
    const results = runLevelSimulation(
      level,
      configuration,
      level.simulation.evaluationCount,
      seed(level.simulation.evaluationSeed),
    );
    const evaluation = evaluateLevel(level, configuration, results);
    expect(evaluation.stars).toBe(0);
    expect(evaluation.tasks[0].blockingPassed).toBe(true);
  });

  it("задача без результатов падает с ошибкой", () => {
    const level = getLevelById("level-01");
    expect(() => evaluateTask(level.tasks[0], {}, {})).toThrow();
  });
});

describe("прогрессия", () => {
  it("XP за звёзды: 100/150/200", () => {
    expect(xpForStars(0)).toBe(0);
    expect(xpForStars(1)).toBe(100);
    expect(xpForStars(2)).toBe(150);
    expect(xpForStars(3)).toBe(200);
    expect(xpForNewStars(1, 3)).toBe(100);
    expect(xpForNewStars(3, 1)).toBe(0);
  });

  it("линейная разблокировка и достижения", () => {
    const starsByLevel: Record<string, StarCount> = {};
    expect(isLevelUnlocked("level-02", LEVEL_IDS, starsByLevel)).toBe(false);
    starsByLevel["level-01"] = 1;
    expect(isLevelUnlocked("level-02", LEVEL_IDS, starsByLevel)).toBe(true);
    starsByLevel["level-07"] = 1;
    starsByLevel["level-01"] = 3;
    const unlocked = computeAchievements({
      starsByLevel,
      humanVsMachineDone: true,
      levelIds: LEVEL_IDS,
    });
    expect(unlocked).toContain("first-contract");
    expect(unlocked).toContain("perfect-balance");
    expect(unlocked).toContain("statistical-mind");
    expect(unlocked).toContain("human-vs-machine");
    expect(unlocked).not.toContain("master-balancer");
    expect(totalStars(starsByLevel)).toBe(4);
    expect(ACHIEVEMENTS).toHaveLength(7);
  });
});
