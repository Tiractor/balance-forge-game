declare const fractionBrand: unique symbol;
declare const percentBrand: unique symbol;
declare const seedBrand: unique symbol;

/**
 * Доля 0..1. WR/LR/DR и все вероятностные метрики внутри приложения хранятся
 * только как Fraction (AGENTS §6, LDD v0.2 §1.2).
 */
export type Fraction = number & { readonly [fractionBrand]: "Fraction" };

/** Процент 0..100. Используется только на границе отображения. */
export type Percent = number & { readonly [percentBrand]: "Percent" };

/** Seed генератора случайных чисел (целое число). */
export type Seed = number & { readonly [seedBrand]: "Seed" };

export function fraction(value: number): Fraction {
  if (!Number.isFinite(value) || value < 0 || value > 1) {
    throw new RangeError(`Fraction вне диапазона 0..1: ${value}`);
  }
  // Диапазон проверен выше, поэтому приведение к бренду безопасно.
  return value as Fraction;
}

export function clampFraction(value: number): Fraction {
  return fraction(Math.min(1, Math.max(0, value)));
}

export function seed(value: number): Seed {
  if (!Number.isInteger(value)) {
    throw new RangeError(`Seed должен быть целым числом: ${value}`);
  }
  // Целочисленность проверена выше, приведение к бренду безопасно.
  return value as Seed;
}

export function toPercent(value: Fraction): Percent {
  // Шкала Fraction 0..1 преобразуется в 0..100; бренд меняется осознанно.
  return (value * 100) as Percent;
}

export function formatPercent(value: Fraction, digits = 1): string {
  return `${toPercent(value).toFixed(digits)}%`;
}
