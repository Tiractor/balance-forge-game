import { sampleStandardDeviation, wilsonInterval } from "@/domain/stats/statistics";
import { fraction } from "@/domain/types/brands";
import type {
  SimulationAccumulator,
  SimulationResult,
  TtkHistogramBin,
} from "@/domain/types/simulation";

function safeAverage(total: number, count: number): number {
  return count > 0 ? total / count : 0;
}

function sortedUnionKeys(a: Record<string, number>, b: Record<string, number>): string[] {
  const keys = new Set<string>([...Object.keys(a), ...Object.keys(b)]);
  return [...keys].sort();
}

function averageByUnit(
  totals: Record<string, number>,
  counts: Record<string, number>,
): Record<string, number> {
  const result: Record<string, number> = {};
  for (const unitId of sortedUnionKeys(totals, counts)) {
    result[unitId] = safeAverage(totals[unitId] ?? 0, counts[unitId] ?? 0);
  }
  return result;
}

function buildTtkHistogram(values: readonly number[]): TtkHistogramBin[] {
  const counts = new Map<number, number>();
  for (const value of values) {
    counts.set(value, (counts.get(value) ?? 0) + 1);
  }
  return [...counts.entries()]
    .sort((left, right) => left[0] - right[0])
    .map(([attacks, count]) => ({ attacks, count }));
}

function ttkRange(values: readonly number[]): { min: number; max: number; mean: number } {
  if (values.length === 0) {
    return { min: 0, max: 0, mean: 0 };
  }
  let min = values[0];
  let max = values[0];
  let sum = 0;
  // Последовательное суммирование — для побитового паритета с Python-калибратором.
  for (const value of values) {
    if (value < min) min = value;
    if (value > max) max = value;
    sum += value;
  }
  return { min, max, mean: sum / values.length };
}

/**
 * Сборка SimulationResult (LDD v0.2 §4.1, LDD v0.3.1) из сырых накопителей.
 * Для стендов (dummy/turret) WR/LR/DR равны нулю и не применяются (LDD §1.2),
 * поэтому инвариант WR+LR+DR=1 проверяется только для боевых сценариев.
 */
export function buildSimulationResult(acc: SimulationAccumulator): SimulationResult {
  const n = acc.totalSimulations;
  if (n <= 0) {
    throw new RangeError("Число симуляций должно быть положительным");
  }
  const winRate = fraction(acc.wins / n);
  const lossRate = fraction(acc.losses / n);
  const drawRate = fraction(acc.draws / n);

  let sumRounds = 0;
  for (const round of acc.rounds) {
    sumRounds += round;
  }
  const averageRounds = sumRounds / n;
  const averageTtk = acc.ttkSum / n;
  const averageDamage = acc.totalAttacks > 0 ? acc.totalDamage / acc.totalAttacks : 0;
  const standardDeviation = sampleStandardDeviation(acc.rounds, averageRounds);
  const ci = wilsonInterval(winRate, n);
  const ttk = ttkRange(acc.ttkValues);
  const ttkStdDev = sampleStandardDeviation(acc.ttkValues, ttk.mean);

  return {
    totalSimulations: n,
    wins: acc.wins,
    losses: acc.losses,
    draws: acc.draws,
    winRate,
    lossRate,
    drawRate,
    averageRounds,
    averageTtk,
    averageDamage,
    standardDeviation,
    confidenceIntervalLower: ci.lower,
    confidenceIntervalUpper: ci.upper,
    seed: acc.seed,
    averageDamageDealtByUnitId: averageByUnit(acc.damageDealt, acc.attacksByUnit),
    averageDamageReceivedByUnitId: averageByUnit(acc.damageReceived, acc.hitsTakenByUnit),
    ttkMin: ttk.min,
    ttkMax: ttk.max,
    ttkMean: ttk.mean,
    ttkStdDev,
    ttkHistogram: buildTtkHistogram(acc.ttkValues),
  };
}
