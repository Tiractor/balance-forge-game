import { simulateDuel } from "@/domain/combat/combat";
import { applyCombo, applyFortify, baseDamage, effectiveDefense } from "@/domain/combat/damage";
import { buildSimulationResult } from "@/domain/simulation/build-result";
import { fraction, seed } from "@/domain/types/brands";
import type { CombatUnit } from "@/domain/types/simulation";
import { describe, expect, it } from "vitest";

function testUnit(
  id: string,
  stats: { hp: number; attack: number; defense: number; speed: number; pen?: number },
  passiveAbility: CombatUnit["passiveAbility"] = "none",
): CombatUnit {
  return {
    id,
    stats: {
      hp: stats.hp,
      attack: stats.attack,
      defense: stats.defense,
      speed: stats.speed,
      armorPenetration: fraction(stats.pen ?? 0),
    },
    passiveAbility,
  };
}

const TEST_OPTIONS = {
  levelId: "test-level",
  scenarioId: "main",
  seed: seed(424242),
  rRange: [0.9, 1.1] as const,
};

describe("формула урона", () => {
  it("DEF_eff = DEF * (1 - PEN)", () => {
    expect(effectiveDefense(30, 0.3)).toBeCloseTo(21, 10);
    expect(effectiveDefense(8, 0)).toBe(8);
  });

  it("Damage = max(1, floor(ATK * 100 / (100 + DEF_eff) * R))", () => {
    expect(baseDamage(16, 8, 0, 1)).toBe(14);
    expect(baseDamage(16, 30, 0, 1)).toBe(12);
    expect(baseDamage(16, 30, 0.25, 1)).toBe(13);
    expect(baseDamage(1, 60, 0, 0.9)).toBe(1);
  });

  it("Combo и Fortify округляются по правилам LDD", () => {
    expect(applyCombo(10)).toBe(12);
    expect(applyCombo(11)).toBe(13);
    expect(applyFortify(10)).toBe(8);
    expect(applyFortify(11)).toBe(9);
  });
});

describe("сражение 1v1", () => {
  it("при равной SPD первым действует участник A (первый в конфигурации)", () => {
    const a = testUnit("a", { hp: 10, attack: 10, defense: 0, speed: 5 });
    const b = testUnit("b", { hp: 10, attack: 10, defense: 0, speed: 5 });
    const result = buildSimulationResult(
      simulateDuel(a, b, { ...TEST_OPTIONS, simulations: 100, rRange: [1, 1] }),
    );
    expect(result.winRate).toBe(1);
    expect(result.lossRate).toBe(0);
  });

  it("более быстрый противник бьёт первым", () => {
    const a = testUnit("a", { hp: 10, attack: 10, defense: 0, speed: 5 });
    const b = testUnit("b", { hp: 10, attack: 10, defense: 0, speed: 6 });
    const result = buildSimulationResult(
      simulateDuel(a, b, { ...TEST_OPTIONS, simulations: 100, rRange: [1, 1] }),
    );
    expect(result.lossRate).toBe(1);
  });

  it("ничья после 30 раундов, если никто не погиб", () => {
    const a = testUnit("a", { hp: 40, attack: 1, defense: 0, speed: 5 });
    const b = testUnit("b", { hp: 40, attack: 1, defense: 0, speed: 5 });
    const result = buildSimulationResult(
      simulateDuel(a, b, { ...TEST_OPTIONS, simulations: 50, rRange: [1, 1] }),
    );
    expect(result.drawRate).toBe(1);
    expect(result.averageRounds).toBe(30);
    expect(result.winRate + result.lossRate + result.drawRate).toBeCloseTo(1, 12);
  });

  it("инвариант WR + LR + DR = 1 на случайных данных", () => {
    const a = testUnit("player", { hp: 100, attack: 16, defense: 8, speed: 10 });
    const b = testUnit("enemy", { hp: 100, attack: 17, defense: 8, speed: 8 });
    const result = buildSimulationResult(simulateDuel(a, b, { ...TEST_OPTIONS, simulations: 300 }));
    expect(result.winRate + result.lossRate + result.drawRate).toBeCloseTo(1, 12);
    expect(result.confidenceIntervalLower).toBeLessThanOrEqual(result.winRate);
    expect(result.winRate).toBeLessThanOrEqual(result.confidenceIntervalUpper);
  });

  it("детерминизм: повторный запуск даёт тот же результат", () => {
    const a = testUnit("player", { hp: 100, attack: 16, defense: 8, speed: 10 });
    const b = testUnit("enemy", { hp: 100, attack: 17, defense: 8, speed: 8 });
    const first = buildSimulationResult(simulateDuel(a, b, { ...TEST_OPTIONS, simulations: 200 }));
    const second = buildSimulationResult(simulateDuel(a, b, { ...TEST_OPTIONS, simulations: 200 }));
    expect(second).toEqual(first);
  });
});
