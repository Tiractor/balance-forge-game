import { STAT_KEYS, type StatKey } from "@/domain/types/units";
import type { ExperimentRecord } from "@/schemas/progress.schema";

export interface StatDiff {
  unitId: string;
  stat: StatKey;
  from: number;
  to: number;
  delta: number;
}

export interface MetricDiff {
  metric: string;
  from: number;
  to: number;
  delta: number;
}

export interface ValueDiff {
  from: number;
  to: number;
  delta: number;
}

export interface ExperimentComparison {
  comparable: boolean;
  warnings: string[];
  configurationDiffs: StatDiff[];
  metricDiffs: MetricDiff[];
  costDiff: ValueDiff;
  objectiveDiff?: ValueDiff;
  starsFrom?: number;
  starsTo?: number;
  sameSeed: boolean;
  simulationsFrom?: number;
  simulationsTo?: number;
}

/**
 * v0.3: сравнение двух экспериментов (LDD v0.3.12).
 * Основной режим — один levelId и taskId; при отличиях выставляется предупреждение,
 * сравниваются только общие показатели.
 */
export function compareExperiments(
  left: ExperimentRecord,
  right: ExperimentRecord,
): ExperimentComparison {
  const warnings: string[] = [];
  if (left.levelId !== right.levelId) {
    warnings.push(`Эксперименты относятся к разным уровням: ${left.levelId} и ${right.levelId}`);
  }
  if (left.taskId !== right.taskId) {
    warnings.push(`Эксперименты относятся к разным задачам: ${left.taskId} и ${right.taskId}`);
  }

  const configurationDiffs: StatDiff[] = [];
  const unitIds = new Set([
    ...Object.keys(left.modifiedConfiguration),
    ...Object.keys(right.modifiedConfiguration),
  ]);
  for (const unitId of [...unitIds].sort()) {
    const leftStats = left.modifiedConfiguration[unitId];
    const rightStats = right.modifiedConfiguration[unitId];
    if (!leftStats || !rightStats) {
      continue;
    }
    for (const stat of STAT_KEYS) {
      const from = leftStats[stat];
      const to = rightStats[stat];
      if (Math.abs(to - from) > 1e-6) {
        configurationDiffs.push({ unitId, stat, from, to, delta: to - from });
      }
    }
  }

  const metricDiffs: MetricDiff[] = [];
  const commonMetrics = Object.keys(left.metrics)
    .filter((key) => key in right.metrics)
    .sort();
  for (const metric of commonMetrics) {
    const from = left.metrics[metric];
    const to = right.metrics[metric];
    if (Math.abs(to - from) > 1e-9) {
      metricDiffs.push({ metric, from, to, delta: to - from });
    }
  }

  const scenarioIds = Object.keys(left.results).filter((id) => id in right.results);
  const firstScenario = scenarioIds[0];
  const simulationsFrom = firstScenario ? left.results[firstScenario].totalSimulations : undefined;
  const simulationsTo = firstScenario ? right.results[firstScenario].totalSimulations : undefined;

  const comparison: ExperimentComparison = {
    comparable: warnings.length === 0,
    warnings,
    configurationDiffs,
    metricDiffs,
    costDiff: { from: left.cost, to: right.cost, delta: right.cost - left.cost },
    sameSeed: left.seed === right.seed,
    simulationsFrom,
    simulationsTo,
  };
  if (left.objectiveValue !== undefined && right.objectiveValue !== undefined) {
    comparison.objectiveDiff = {
      from: left.objectiveValue,
      to: right.objectiveValue,
      delta: right.objectiveValue - left.objectiveValue,
    };
  }
  if (left.stars !== undefined) {
    comparison.starsFrom = left.stars;
  }
  if (right.stars !== undefined) {
    comparison.starsTo = right.stars;
  }
  return comparison;
}
