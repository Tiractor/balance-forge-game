import type { ScenarioOutcome } from "@/domain/simulation/engine";
import type { TaskConfiguration } from "@/domain/simulation/scenarios";
import type { TaskDefinition } from "@/schemas/level.schema";
import { computeTaskCost } from "./configuration";

/**
 * Имена метрик задачи (единый плоский словарь):
 *  - одиночный сценарий: wr, dr, averageRounds, averageTtk, averageDamage, ciWidth, ...
 *  - duel-sequence: "<encounterId>.wr", ..., плюс maxDr;
 *  - pvp-matrix: pairWr.<a>.<b> (в обе стороны), classWr.<class>, spread, maxDr;
 *  - pve-matrix: pairWr.<class>.<enemy>, classWr.<class>, spread, maxDr;
 *  - служебные: cost, objective, gaCompleted.
 */
const FLAT_SUFFIXES = [
  "wr",
  "lr",
  "dr",
  "averageRounds",
  "averageTtk",
  "averageDamage",
  "standardDeviation",
  "ciWidth",
  "averageHitsToDefeat",
  "totalSimulations",
] as const;

function requireOutcome(
  outcomes: Record<string, ScenarioOutcome>,
  scenarioId: string,
): ScenarioOutcome {
  const outcome = outcomes[scenarioId];
  if (!outcome) {
    throw new Error(`Нет результата симуляции для сценария "${scenarioId}"`);
  }
  return outcome;
}

function assignFlatMetrics(
  metrics: Record<string, number>,
  prefix: string,
  outcome: ScenarioOutcome,
): void {
  const result = outcome.result;
  metrics[`${prefix}wr`] = result.winRate;
  metrics[`${prefix}lr`] = result.lossRate;
  metrics[`${prefix}dr`] = result.drawRate;
  metrics[`${prefix}averageRounds`] = result.averageRounds;
  metrics[`${prefix}averageTtk`] = result.averageTtk;
  metrics[`${prefix}averageDamage`] = result.averageDamage;
  metrics[`${prefix}standardDeviation`] = result.standardDeviation;
  metrics[`${prefix}ciWidth`] = result.confidenceIntervalUpper - result.confidenceIntervalLower;
  metrics[`${prefix}averageHitsToDefeat`] = outcome.averageHitsToDefeat;
  metrics[`${prefix}totalSimulations`] = result.totalSimulations;
}

function average(values: readonly number[]): number {
  let sum = 0;
  for (const value of values) {
    sum += value;
  }
  return values.length > 0 ? sum / values.length : 0;
}

function pushClassValue(map: Map<string, number[]>, classId: string, value: number): void {
  const list = map.get(classId);
  if (list) {
    list.push(value);
  } else {
    map.set(classId, [value]);
  }
}

function assignClassMetrics(
  metrics: Record<string, number>,
  classValues: Map<string, number[]>,
): void {
  let minValue = Number.POSITIVE_INFINITY;
  let maxValue = Number.NEGATIVE_INFINITY;
  for (const [classId, values] of classValues) {
    const classWinRate = average(values);
    metrics[`classWr.${classId}`] = classWinRate;
    minValue = Math.min(minValue, classWinRate);
    maxValue = Math.max(maxValue, classWinRate);
  }
  metrics.spread = maxValue - minValue;
}

/** Строит словарь метрик задачи по результатам симуляций (без objective/gaCompleted). */
export function buildTaskMetrics(
  task: TaskDefinition,
  config: TaskConfiguration,
  outcomes: Record<string, ScenarioOutcome>,
): Record<string, number> {
  const metrics: Record<string, number> = {
    cost: computeTaskCost(task, config),
  };
  const scenario = task.scenario;

  switch (scenario.kind) {
    case "duel":
    case "dummy":
    case "turret": {
      const outcome = requireOutcome(outcomes, "main");
      assignFlatMetrics(metrics, "", outcome);
      metrics.maxDr = outcome.result.drawRate;
      break;
    }
    case "duel-sequence": {
      let maxDr = 0;
      for (const encounter of scenario.encounters) {
        const outcome = requireOutcome(outcomes, encounter.id);
        assignFlatMetrics(metrics, `${encounter.id}.`, outcome);
        maxDr = Math.max(maxDr, outcome.result.drawRate);
      }
      metrics.maxDr = maxDr;
      break;
    }
    case "scenario-group": {
      let maxDr = 0;
      for (const child of scenario.scenarios) {
        const outcome = requireOutcome(outcomes, child.id);
        assignFlatMetrics(metrics, `${child.id}.`, outcome);
        maxDr = Math.max(maxDr, outcome.result.drawRate);
      }
      metrics.maxDr = maxDr;
      break;
    }
    case "pvp-matrix": {
      let maxDr = 0;
      const classValues = new Map<string, number[]>();
      for (const [idA, idB] of scenario.pairings) {
        const outcome = requireOutcome(outcomes, `pair:${idA}:${idB}`);
        const result = outcome.result;
        metrics[`pairWr.${idA}.${idB}`] = result.winRate;
        // Поражения участника A — это победы участника B (LDD v0.2, Уровень 6).
        metrics[`pairWr.${idB}.${idA}`] = result.lossRate;
        metrics[`pairDr.${idA}.${idB}`] = result.drawRate;
        maxDr = Math.max(maxDr, result.drawRate);
        pushClassValue(classValues, idA, result.winRate);
        pushClassValue(classValues, idB, result.lossRate);
      }
      assignClassMetrics(metrics, classValues);
      metrics.maxDr = maxDr;
      break;
    }
    case "pve-matrix": {
      let maxDr = 0;
      const classValues = new Map<string, number[]>();
      for (const classId of scenario.classes) {
        for (const enemyId of scenario.enemies) {
          const outcome = requireOutcome(outcomes, `pair:${classId}:${enemyId}`);
          const result = outcome.result;
          metrics[`pairWr.${classId}.${enemyId}`] = result.winRate;
          metrics[`pairDr.${classId}.${enemyId}`] = result.drawRate;
          maxDr = Math.max(maxDr, result.drawRate);
          pushClassValue(classValues, classId, result.winRate);
        }
      }
      assignClassMetrics(metrics, classValues);
      metrics.maxDr = maxDr;
      break;
    }
  }

  return metrics;
}

/**
 * Все метрики, которые могут быть у задачи (для валидации ссылок в JSON уровня).
 * Возвращает точные имена, доступные evaluator-у.
 */
export function describeAvailableMetrics(task: TaskDefinition): string[] {
  const keys = new Set<string>([
    "cost",
    "maxDr",
    "spread",
    "gaCompleted",
    "manualValidated",
    "gaValidated",
    "solutionSelected",
    "objective",
    "patchSlots",
  ]);
  const scenario = task.scenario;
  switch (scenario.kind) {
    case "duel":
    case "dummy":
    case "turret":
      for (const suffix of FLAT_SUFFIXES) {
        keys.add(suffix);
      }
      break;
    case "duel-sequence":
      for (const encounter of scenario.encounters) {
        for (const suffix of FLAT_SUFFIXES) {
          keys.add(`${encounter.id}.${suffix}`);
        }
      }
      break;
    case "scenario-group":
      for (const child of scenario.scenarios) {
        for (const suffix of FLAT_SUFFIXES) {
          keys.add(`${child.id}.${suffix}`);
        }
      }
      break;
    case "pvp-matrix": {
      const classes = new Set<string>();
      for (const [idA, idB] of scenario.pairings) {
        classes.add(idA);
        classes.add(idB);
        keys.add(`pairWr.${idA}.${idB}`);
        keys.add(`pairWr.${idB}.${idA}`);
        keys.add(`pairDr.${idA}.${idB}`);
      }
      for (const classId of classes) {
        keys.add(`classWr.${classId}`);
      }
      break;
    }
    case "pve-matrix":
      for (const classId of scenario.classes) {
        keys.add(`classWr.${classId}`);
        for (const enemyId of scenario.enemies) {
          keys.add(`pairWr.${classId}.${enemyId}`);
          keys.add(`pairDr.${classId}.${enemyId}`);
        }
      }
      break;
  }
  return [...keys];
}
