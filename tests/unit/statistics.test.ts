import { sampleStandardDeviation, wilsonInterval } from "@/domain/stats/statistics";
import { formatPercent, fraction, seed, toPercent } from "@/domain/types/brands";
import { describe, expect, it } from "vitest";

describe("брендированные типы", () => {
  it("Fraction проверяет диапазон 0..1", () => {
    expect(fraction(0)).toBe(0);
    expect(fraction(1)).toBe(1);
    expect(() => fraction(-0.1)).toThrow();
    expect(() => fraction(1.1)).toThrow();
    expect(() => fraction(Number.NaN)).toThrow();
  });

  it("Percent получается только из Fraction на границе отображения", () => {
    expect(toPercent(fraction(0.6))).toBeCloseTo(60, 10);
    expect(formatPercent(fraction(0.611), 1)).toBe("61.1%");
  });

  it("Seed принимает только целые", () => {
    expect(seed(42)).toBe(42);
    expect(() => seed(42.5)).toThrow();
  });
});

describe("Wilson CI", () => {
  it("ширины интервала соответствуют LDD v0.2 (p ≈ 0.6)", () => {
    const cases: Array<[number, number]> = [
      [50, 0.262],
      [200, 0.135],
      [500, 0.086],
      [1000, 0.061],
    ];
    for (const [n, expectedWidth] of cases) {
      const interval = wilsonInterval(fraction(0.6), n);
      expect(interval.width, `N=${n}`).toBeCloseTo(expectedWidth, 2);
    }
  });

  it("интервал содержит наблюдаемую долю и ограничен 0..1", () => {
    for (const p of [0, 0.01, 0.25, 0.5, 0.75, 0.99, 1]) {
      for (const n of [10, 50, 500]) {
        const interval = wilsonInterval(fraction(p), n);
        expect(interval.lower).toBeLessThanOrEqual(p + 1e-12);
        expect(interval.upper).toBeGreaterThanOrEqual(p - 1e-12);
        expect(interval.lower).toBeGreaterThanOrEqual(0);
        expect(interval.upper).toBeLessThanOrEqual(1);
      }
    }
  });
});

describe("standardDeviation", () => {
  it("выборочное СКО с делителем N-1", () => {
    expect(sampleStandardDeviation([2, 4, 4, 4, 5, 5, 7, 9], 5)).toBeCloseTo(2.13809, 4);
    expect(sampleStandardDeviation([], 0)).toBe(0);
    expect(sampleStandardDeviation([5], 5)).toBe(0);
  });
});
