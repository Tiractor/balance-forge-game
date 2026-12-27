import { type LevelConfiguration, createTaskConfiguration } from "@/domain/evaluator/configuration";
import type { TestAllocation } from "@/domain/evaluator/test-plan";
import type { Seed } from "@/domain/types/brands";
import type { LevelDefinition } from "@/schemas/level.schema";
import {
  type JobScenario,
  type SimulationJobResults,
  runSimulationJob,
  toJobScenarios,
} from "./engine";
import { resolveTaskScenarios } from "./scenarios";

export interface LevelJobOptions {
  /** v0.3: распределение дополнительных симуляций testPlan (уровень 7). */
  testAllocation?: TestAllocation;
  /** v0.3: только пилотная выборка testPlan (диагностический baseline). */
  pilotOnly?: boolean;
}

/** Список сценариев всех задач уровня для конкретной конфигурации. */
export function buildLevelJobScenarios(
  level: LevelDefinition,
  configuration: LevelConfiguration,
  options: LevelJobOptions = {},
): JobScenario[] {
  const plan = level.simulation.testPlan;
  const scenarios: JobScenario[] = [];
  for (const task of level.tasks) {
    const taskConfig = configuration[task.taskId] ?? createTaskConfiguration(task);
    const resolved = toJobScenarios(task.taskId, resolveTaskScenarios(task, taskConfig));
    for (const scenario of resolved) {
      if (plan) {
        const planScenario = plan.scenarios.find((item) => item.id === scenario.scenarioId);
        if (planScenario) {
          const additional = options.testAllocation?.[planScenario.id] ?? plan.minAdditional;
          scenario.simulations = options.pilotOnly ? plan.pilotN : plan.pilotN + additional;
          scenario.seed = planScenario.seed;
        }
      }
      scenarios.push(scenario);
    }
  }
  return scenarios;
}

export interface LevelSimulationRequest {
  levelId: string;
  seed: Seed;
  rRange: readonly [number, number];
  simulations: number;
  scenarios: JobScenario[];
}

export function buildLevelSimulationRequest(
  level: LevelDefinition,
  configuration: LevelConfiguration,
  simulations: number,
  seedValue: Seed,
  options: LevelJobOptions = {},
): LevelSimulationRequest {
  return {
    levelId: level.levelId,
    seed: seedValue,
    rRange: level.simulation.rRange,
    simulations,
    scenarios: buildLevelJobScenarios(level, configuration, options),
  };
}

/** Полная симуляция уровня: все задачи и сценарии на одном seed и числе симуляций. */
export function runLevelSimulation(
  level: LevelDefinition,
  configuration: LevelConfiguration,
  simulations: number,
  seedValue: Seed,
  options: LevelJobOptions = {},
): SimulationJobResults {
  const request = buildLevelSimulationRequest(
    level,
    configuration,
    simulations,
    seedValue,
    options,
  );
  return runSimulationJob(request.scenarios, {
    levelId: request.levelId,
    seed: request.seed,
    rRange: request.rRange,
    simulations: request.simulations,
  });
}
