import { type Fraction, clampFraction } from "@/domain/types/brands";

/** z для 95% доверительного интервала Уилсона (AGENTS §9). */
export const WILSON_Z = 1.96;

export interface WilsonInterval {
  lower: Fraction;
  upper: Fraction;
  width: number;
}

/** Среднее арифметическое; суммирование строго последовательное (для паритета с Python). */
export function mean(values: readonly number[]): number {
  let sum = 0;
  for (const value of values) {
    sum += value;
  }
  return values.length > 0 ? sum / values.length : 0;
}

/**
 * Выборочное стандартное отклонение (делитель N-1).
 * Сумма квадратов отклонений накапливается последовательно — так же в Python.
 */
export function sampleStandardDeviation(values: readonly number[], meanValue: number): number {
  const n = values.length;
  if (n < 2) {
    return 0;
  }
  let acc = 0;
  for (const value of values) {
    const diff = value - meanValue;
    acc += diff * diff;
  }
  return Math.sqrt(acc / (n - 1));
}

/**
 * Wilson 95% для WR (AGENTS §9, LDD v0.2 §Уровень 7).
 * Формула и порядок операций дублируются в scripts/calibrate.py.
 */
export function wilsonInterval(winRate: Fraction, n: number): WilsonInterval {
  const z = WILSON_Z;
  const z2 = z * z;
  const p = winRate;
  const denom = 1 + z2 / n;
  const center = (p + z2 / (2 * n)) / denom;
  const half = (z * Math.sqrt((p * (1 - p)) / n + z2 / (4 * n * n))) / denom;
  const lower = clampFraction(center - half);
  const upper = clampFraction(center + half);
  return { lower, upper, width: upper - lower };
}
