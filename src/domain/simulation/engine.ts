import { simulateDuel, simulateStand } from "@/domain/combat/combat";
import { type Seed, seed } from "@/domain/types/brands";
import type { ScenarioKind, SimulationResult } from "@/domain/types/simulation";
import { buildSimulationResult } from "./build-result";
import type { ResolvedScenario } from "./scenarios";

export interface ScenarioOutcome {
  scenarioId: string;
  kind: ScenarioKind;
  result: SimulationResult;
  /** Среднее число атак до поражения цели (для турели = HitsToDefeat). */
  averageHitsToDefeat: number;
}

export interface ScenarioRunOptions {
  levelId: string;
  seed: Seed;
  rRange: readonly [number, number];
  simulations: number;
  onProgress?: (done: number) => void;
  batchSize?: number;
}

/** Запускает одну серию симуляций для развёрнутого сценария. */
export function runScenario(
  scenario: ResolvedScenario,
  options: ScenarioRunOptions,
): ScenarioOutcome {
  const runnerOptions = {
    levelId: options.levelId,
    scenarioId: scenario.scenarioId,
    simulations: options.simulations,
    seed: options.seed,
    rRange: options.rRange,
    onBatch: options.onProgress,
    batchSize: options.batchSize,
  };
  const accumulator =
    scenario.kind === "duel"
      ? simulateDuel(scenario.a, scenario.b, runnerOptions)
      : simulateStand(scenario.a, scenario.b, runnerOptions);
  const result = buildSimulationResult(accumulator);
  return {
    scenarioId: scenario.scenarioId,
    kind: scenario.kind,
    result,
    averageHitsToDefeat: result.averageTtk,
  };
}

/** Сценарий, помеченный задачей, для батч-запуска в воркере. */
export interface JobScenario extends ResolvedScenario {
  taskId: string;
  /** v0.3: переопределение числа симуляций (testPlan уровня 7). */
  simulations?: number;
  /** v0.3: собственный seed сценария (testPlan уровня 7). */
  seed?: number;
}

export interface SimulationJobOptions {
  levelId: string;
  seed: Seed;
  rRange: readonly [number, number];
  simulations: number;
  onProgress?: (done: number, total: number) => void;
  batchSize?: number;
}

export type SimulationJobResults = Record<string, Record<string, ScenarioOutcome>>;

/**
 * Выполняет все сценарии задания подряд, отдавая прогресс по батчам.
 * Результат: taskId -> scenarioId -> исход.
 */
export function runSimulationJob(
  scenarios: readonly JobScenario[],
  options: SimulationJobOptions,
): SimulationJobResults {
  let total = 0;
  for (const scenario of scenarios) {
    total += scenario.simulations ?? options.simulations;
  }
  let completed = 0;
  const results: SimulationJobResults = {};

  for (const scenario of scenarios) {
    const scenarioSimulations = scenario.simulations ?? options.simulations;
    const outcome = runScenario(scenario, {
      levelId: options.levelId,
      seed: scenario.seed !== undefined ? seed(scenario.seed) : options.seed,
      rRange: options.rRange,
      simulations: scenarioSimulations,
      batchSize: options.batchSize,
      onProgress: (localDone) => {
        options.onProgress?.(completed + localDone, total);
      },
    });
    completed += scenarioSimulations;
    const taskResults = results[scenario.taskId] ?? {};
    taskResults[scenario.scenarioId] = outcome;
    results[scenario.taskId] = taskResults;
  }

  return results;
}

/** Собирает плоский список сценариев для батч-запуска по задаче. */
export function toJobScenarios(
  taskId: string,
  scenarios: readonly ResolvedScenario[],
): JobScenario[] {
  return scenarios.map((scenario) => ({ ...scenario, taskId }));
}
