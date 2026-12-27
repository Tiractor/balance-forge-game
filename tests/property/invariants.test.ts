import { simulateDuel, simulateStand } from "@/domain/combat/combat";
import { baseDamage } from "@/domain/combat/damage";
import { buildSimulationResult } from "@/domain/simulation/build-result";
import { wilsonInterval } from "@/domain/stats/statistics";
import { fraction, seed } from "@/domain/types/brands";
import type { CombatUnit } from "@/domain/types/simulation";
import fc from "fast-check";
import { describe, expect, it } from "vitest";

const statsArb = fc.record({
  hp: fc.integer({ min: 1, max: 80 }),
  attack: fc.integer({ min: 1, max: 30 }),
  defense: fc.integer({ min: 0, max: 20 }),
  speed: fc.integer({ min: 1, max: 20 }),
  pen: fc.constantFrom(0, 0.1, 0.25, 0.5),
});

function toUnit(
  id: string,
  raw: {
    hp: number;
    attack: number;
    defense: number;
    speed: number;
    pen: number;
  },
): CombatUnit {
  return {
    id,
    stats: {
      hp: raw.hp,
      attack: raw.attack,
      defense: raw.defense,
      speed: raw.speed,
      armorPenetration: fraction(raw.pen),
    },
    passiveAbility: "none",
  };
}

describe("property-based инварианты", () => {
  it("Damage ≥ 1 при любых допустимых параметрах", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 40 }),
        fc.integer({ min: 0, max: 60 }),
        fc.constantFrom(0, 0.1, 0.25, 0.5),
        fc.float({ min: 0.75, max: 1.25, noNaN: true }),
        (attack, defense, pen, r) => {
          expect(baseDamage(attack, defense, pen, r)).toBeGreaterThanOrEqual(1);
        },
      ),
      { numRuns: 100 },
    );
  });

  it("урон монотонен по ATK", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 39 }),
        fc.integer({ min: 0, max: 60 }),
        fc.float({ min: 0.75, max: 1.25, noNaN: true }),
        (attack, defense, r) => {
          expect(baseDamage(attack + 1, defense, 0, r)).toBeGreaterThanOrEqual(
            baseDamage(attack, defense, 0, r),
          );
        },
      ),
      { numRuns: 100 },
    );
  });

  it("для боевого сценария WR + LR + DR = 1 и CI накрывает WR", () => {
    fc.assert(
      fc.property(
        statsArb,
        statsArb,
        fc.integer({ min: 1, max: 100000 }),
        (rawA, rawB, seedValue) => {
          const a = toUnit("a", rawA);
          const b = toUnit("b", rawB);
          const result = buildSimulationResult(
            simulateDuel(a, b, {
              levelId: "property",
              scenarioId: "duel",
              simulations: 40,
              seed: seed(seedValue),
              rRange: [0.9, 1.1],
            }),
          );
          const sum = result.winRate + result.lossRate + result.drawRate;
          expect(Math.abs(sum - 1)).toBeLessThan(1e-12);
          expect(result.averageRounds).toBeGreaterThanOrEqual(1);
          expect(result.averageRounds).toBeLessThanOrEqual(30);
          expect(result.confidenceIntervalLower).toBeLessThanOrEqual(result.winRate + 1e-12);
          expect(result.winRate).toBeLessThanOrEqual(result.confidenceIntervalUpper + 1e-12);
        },
      ),
      { numRuns: 30 },
    );
  });

  it("TTK монотонен по HP манекена (те же случайные числа)", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 20, max: 200 }),
        fc.integer({ min: 1, max: 19 }),
        (hpLow, delta) => {
          const attacker = toUnit("attacker", {
            hp: 100,
            attack: 16,
            defense: 8,
            speed: 10,
            pen: 0,
          });
          const lowDummy = toUnit("dummy", {
            hp: hpLow,
            attack: 0,
            defense: 8,
            speed: 0,
            pen: 0,
          });
          const highDummy = toUnit("dummy", {
            hp: hpLow + delta,
            attack: 0,
            defense: 8,
            speed: 0,
            pen: 0,
          });
          const options = {
            levelId: "property",
            scenarioId: "ttk",
            simulations: 30,
            seed: seed(777),
            rRange: [0.9, 1.1] as const,
          };
          const low = buildSimulationResult(simulateStand(attacker, lowDummy, options));
          const high = buildSimulationResult(simulateStand(attacker, highDummy, options));
          expect(high.averageTtk).toBeGreaterThanOrEqual(low.averageTtk);
        },
      ),
      { numRuns: 25 },
    );
  });

  it("Wilson CI всегда содержит p и лежит в [0, 1]", () => {
    fc.assert(
      fc.property(
        fc.float({ min: 0, max: 1, noNaN: true }),
        fc.integer({ min: 2, max: 2000 }),
        (p, n) => {
          const ci = wilsonInterval(fraction(p), n);
          expect(ci.lower).toBeLessThanOrEqual(p + 1e-12);
          expect(ci.upper).toBeGreaterThanOrEqual(p - 1e-12);
          expect(ci.lower).toBeGreaterThanOrEqual(0);
          expect(ci.upper).toBeLessThanOrEqual(1);
        },
      ),
      { numRuns: 100 },
    );
  });
});
