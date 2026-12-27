import {
  allowedValues,
  cloneTaskConfiguration,
  computeTaskCost,
} from "@/domain/evaluator/configuration";
import { buildTaskMetrics } from "@/domain/evaluator/metrics";
import { hashKey, mulberry32 } from "@/domain/prng/random-provider";
import { runSimulationJob, toJobScenarios } from "@/domain/simulation/engine";
import { type TaskConfiguration, resolveTaskScenarios } from "@/domain/simulation/scenarios";
import { seed as seedOf } from "@/domain/types/brands";
import { type StatKey, setUnitStat } from "@/domain/types/units";
import type { GeneticSettings, TaskDefinition } from "@/schemas/level.schema";
import { type GeneSpace, runGenetic } from "./genetic";
import { computeJ } from "./objective";

export interface GaSimulationSettings {
  trainingSeed: number;
  gaSeed: number;
  rRange: readonly [number, number];
  candidateSimulations: number;
}

export interface GaRequest {
  levelId: string;
  task: TaskDefinition;
  initialConfiguration: TaskConfiguration;
  simulation: GaSimulationSettings;
  genetic: GeneticSettings;
}

export interface GaProgress {
  done: number;
  total: number;
  generation: number;
  best: number;
}

export interface GaResult {
  completed: true;
  bestConfiguration: TaskConfiguration;
  bestObjectiveTraining: number;
  bestMetrics: Record<string, number>;
  generations: number;
  evaluations: number;
  stopReason: "max-generations" | "stagnation";
  history: number[];
}

/** Применяет геном (индексы значений) к конфигурации. */
export function applyGenomeToConfiguration(
  initial: TaskConfiguration,
  spaces: readonly GeneSpace[],
  genome: readonly number[],
): TaskConfiguration {
  const config = cloneTaskConfiguration(initial);
  spaces.forEach((space, geneIndex) => {
    const stats = config[space.unitId];
    if (!stats) {
      throw new Error(`Нет конфигурации для юнита "${space.unitId}"`);
    }
    setUnitStat(stats, space.stat, space.values[genome[geneIndex]]);
  });
  return config;
}

interface CandidateOutcome {
  objective: number;
  metrics: Record<string, number>;
}

/**
 * Запуск GA уровня 9: кандидаты оцениваются на Training Seed (CRN),
 * GA Seed управляет только операторами отбора/скрещивания/мутации.
 */
export function runGaForTask(
  request: GaRequest,
  onProgress?: (progress: GaProgress) => void,
): GaResult {
  const { levelId, task, initialConfiguration, simulation, genetic } = request;
  const objective = task.objective;
  if (!objective) {
    throw new Error(`Задача "${task.taskId}" не содержит целевой функции`);
  }

  const spaces: GeneSpace[] = task.editableParameters.map((param) => ({
    unitId: param.unitId,
    stat: param.stat as StatKey,
    values: allowedValues(param.min, param.max, param.step),
  }));

  const evaluateCandidate = (config: TaskConfiguration): CandidateOutcome => {
    const scenarios = toJobScenarios(task.taskId, resolveTaskScenarios(task, config));
    const results = runSimulationJob(scenarios, {
      levelId,
      seed: seedOf(simulation.trainingSeed),
      rRange: simulation.rRange,
      simulations: simulation.candidateSimulations,
    });
    const outcomes = results[task.taskId];
    if (!outcomes) {
      throw new Error("GA: симуляция не вернула результатов");
    }
    const metrics = buildTaskMetrics(task, config, outcomes);
    const cost = computeTaskCost(task, config);
    const value = computeJ(objective, metrics.wr ?? 0, metrics.averageRounds ?? 0, cost);
    return { objective: value, metrics };
  };

  const gaSeedStream = mulberry32(hashKey(`${simulation.gaSeed}:${levelId}:ga`));

  const result = runGenetic({
    spaces,
    populationSize: genetic.populationSize,
    maxGenerations: genetic.maxGenerations,
    elitism: genetic.elitism,
    crossoverProbability: genetic.crossoverProbability,
    mutationProbability: genetic.mutationProbability,
    stagnationGenerations: genetic.stagnationGenerations,
    stagnationEpsilon: genetic.stagnationEpsilon,
    random: gaSeedStream,
    evaluate: (genome) => {
      const config = applyGenomeToConfiguration(initialConfiguration, spaces, genome);
      return evaluateCandidate(config).objective;
    },
    onProgress: (done, total, generation, best) => {
      onProgress?.({ done, total, generation, best });
    },
  });

  const bestConfiguration = applyGenomeToConfiguration(
    initialConfiguration,
    spaces,
    result.bestGenome,
  );
  const bestOutcome = evaluateCandidate(bestConfiguration);

  return {
    completed: true,
    bestConfiguration,
    bestObjectiveTraining: bestOutcome.objective,
    bestMetrics: bestOutcome.metrics,
    generations: result.generations,
    evaluations: result.evaluations,
    stopReason: result.stopReason,
    history: result.history,
  };
}
