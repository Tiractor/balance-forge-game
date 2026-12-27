import { getLevelById } from "@/data/levels";
import {
  countLevelModifiedSlots,
  countModifiedSlots,
  createInitialConfiguration,
} from "@/domain/evaluator/configuration";
import { evaluateLevel } from "@/domain/evaluator/evaluator";
import {
  adjustAllocation,
  defaultAllocation,
  spentCredits,
  totalSimulationsFor,
  validateAllocation,
} from "@/domain/evaluator/test-plan";
import { runLevelSimulation } from "@/domain/simulation/level-request";
import { fraction, seed } from "@/domain/types/brands";
import { describe, expect, it } from "vitest";

describe("v0.3: Patch Slots", () => {
  it("слот занимается только при итоговом отличии от исходного значения", () => {
    const level = getLevelById("level-04");
    const task = level.tasks[0];
    const config = createInitialConfiguration(level).main;
    expect(countModifiedSlots(task, config)).toBe(0);
    config.enemy.attack = 17;
    expect(countModifiedSlots(task, config)).toBe(1);
    config.enemy.attack = 19;
    expect(countModifiedSlots(task, config)).toBe(0);
    config.enemy.attack = 17;
    config.enemy.hp = 95;
    config.enemy.defense = 9;
    expect(countModifiedSlots(task, config)).toBe(3);
  });

  it("уровень 4: превышение 2 слотов нарушает блокирующее ограничение", () => {
    const level = getLevelById("level-04");
    const config = createInitialConfiguration(level);
    config.main.enemy.hp = 95;
    config.main.enemy.attack = 17;
    config.main.enemy.defense = 9;
    const results = runLevelSimulation(
      level,
      config,
      level.simulation.evaluationCount,
      seed(level.simulation.evaluationSeed),
    );
    const evaluation = evaluateLevel(level, config, results);
    expect(evaluation.tasks[0].blockingPassed).toBe(false);
    expect(evaluation.stars).toBe(0);
  });

  it("уровень 5: Patch Slots считаются по всем трём задачам (scope = level)", () => {
    const level = getLevelById("level-05");
    const config = createInitialConfiguration(level);
    // Эталон 3★: Guardian HP 130, Duelist ATK 22, Arcanist ATK 24 + PEN 0.25 → 4 слота.
    config.guardian.guardian.hp = 130;
    config.duelist.duelist.attack = 22;
    config.arcanist.arcanist.attack = 24;
    config.arcanist.arcanist.armorPenetration = fraction(0.25);
    expect(countLevelModifiedSlots(level, config)).toBe(4);
    const results = runLevelSimulation(
      level,
      config,
      level.simulation.evaluationCount,
      seed(level.simulation.evaluationSeed),
    );
    const evaluation = evaluateLevel(level, config, results);
    for (const task of evaluation.tasks) {
      expect(task.blockingPassed).toBe(true);
      expect(task.metrics.patchSlots).toBe(4);
    }
    config.duelist.duelist.attack = 21;
    expect(countLevelModifiedSlots(level, config)).toBe(4);
    const totalEditable = level.tasks.reduce(
      (sum, task) => sum + task.editableParameters.length,
      0,
    );
    expect(totalEditable).toBe(4);
    const blocking = evaluateLevel(level, config, results);
    expect(blocking.tasks[0].blockingPassed).toBe(true);
  });
});

describe("v0.3: Test Plan и QA Credits", () => {
  const level = getLevelById("level-07");
  const plan = level.simulation.testPlan;
  if (!plan) {
    throw new Error("level-07 должен содержать testPlan");
  }

  it("минимальное распределение в пределах бюджета и валидно", () => {
    const allocation = defaultAllocation(plan);
    expect(spentCredits(plan, allocation)).toBe(plan.minAdditional * plan.scenarios.length);
    expect(validateAllocation(plan, allocation)).toEqual([]);
    expect(totalSimulationsFor(plan, allocation, "guardian-bruiser")).toBe(
      plan.pilotN + plan.minAdditional,
    );
  });

  it("распределение увеличивается по шагу и не превышает бюджет", () => {
    let allocation = defaultAllocation(plan);
    const budgetSteps = Math.floor(
      (plan.budget - spentCredits(plan, allocation)) / plan.allocationStep,
    );
    for (let index = 0; index < budgetSteps + 5; index += 1) {
      allocation = adjustAllocation(plan, allocation, "guardian-bruiser", 1);
    }
    expect(spentCredits(plan, allocation)).toBeLessThanOrEqual(plan.budget);
    expect(allocation["guardian-bruiser"] % plan.allocationStep).toBe(0);
    const notEnough = adjustAllocation(plan, allocation, "duelist-scout", -1);
    expect(notEnough["duelist-scout"]).toBe(plan.minAdditional);
    const invalid = { ...allocation };
    invalid["guardian-bruiser"] = (allocation["guardian-bruiser"] ?? 0) + 500;
    expect(validateAllocation(plan, invalid)).not.toEqual([]);
  });
});
