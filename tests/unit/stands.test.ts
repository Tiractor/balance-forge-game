import { simulateStand } from "@/domain/combat/combat";
import { buildSimulationResult } from "@/domain/simulation/build-result";
import { fraction, seed } from "@/domain/types/brands";
import type { CombatUnit } from "@/domain/types/simulation";
import { describe, expect, it } from "vitest";

function unit(
  id: string,
  stats: { hp: number; attack: number; defense: number; speed: number },
  passiveAbility: CombatUnit["passiveAbility"] = "none",
): CombatUnit {
  return {
    id,
    stats: {
      hp: stats.hp,
      attack: stats.attack,
      defense: stats.defense,
      speed: stats.speed,
      armorPenetration: fraction(0),
    },
    passiveAbility,
  };
}

const OPTIONS = {
  levelId: "test-level",
  scenarioId: "main",
  seed: seed(424242),
  rRange: [0.9, 1.1] as const,
};

describe("тренировочные стенды", () => {
  it("Combo срабатывает на каждой третьей атаке", () => {
    const attacker = unit("duelist", { hp: 95, attack: 10, defense: 0, speed: 13 }, "combo");
    const dummy = unit("dummy", { hp: 100, attack: 0, defense: 0, speed: 0 });
    const result = buildSimulationResult(
      simulateStand(attacker, dummy, { ...OPTIONS, simulations: 20, rRange: [1, 1] }),
    );
    // 10,10,12 | 10,10,12 | 10,10,12 | 10,10 => 10 атак
    expect(result.averageTtk).toBe(10);
    expect(result.averageDamage).toBeCloseTo(106 / 10, 10);
  });

  it("Fortify один раз снижает удар на 25% (снижение округляется вниз)", () => {
    const turret = unit("turret", { hp: 1, attack: 25, defense: 0, speed: 0 });
    const target = unit("guardian", { hp: 100, attack: 16, defense: 0, speed: 8 }, "fortify");
    const withFortify = buildSimulationResult(
      simulateStand(turret, target, { ...OPTIONS, simulations: 10, rRange: [1, 1] }),
    );
    // 100 -> 75 -> 50 -> (Fortify: 25-6=19) 31 -> 6 -> 0: 5 атак
    expect(withFortify.averageTtk).toBe(5);
    const plain = unit("guardian", { hp: 100, attack: 16, defense: 0, speed: 8 });
    const withoutFortify = buildSimulationResult(
      simulateStand(turret, plain, { ...OPTIONS, simulations: 10, rRange: [1, 1] }),
    );
    // 100 -> 75 -> 50 -> 25 -> 0: 4 атаки
    expect(withoutFortify.averageTtk).toBe(4);
  });

  it("CRN: увеличение N продолжает ту же последовательность", () => {
    const attacker = unit("player", { hp: 95, attack: 18, defense: 6, speed: 13 });
    const dummy = unit("dummy", { hp: 120, attack: 0, defense: 8, speed: 0 });
    const small = simulateStand(attacker, dummy, { ...OPTIONS, simulations: 100 });
    const large = simulateStand(attacker, dummy, { ...OPTIONS, simulations: 500 });
    expect(large.ttkSum).toBeGreaterThanOrEqual(small.ttkSum);
    expect(large.totalAttacks).toBeGreaterThanOrEqual(small.totalAttacks);
  });
});
