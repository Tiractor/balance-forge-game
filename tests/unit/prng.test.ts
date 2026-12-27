import {
  deterministicUnitInterval,
  hashKey,
  mulberry32,
  randomKey,
  randomMultiplier,
} from "@/domain/prng/random-provider";
import { seed } from "@/domain/types/brands";
import { describe, expect, it } from "vitest";

describe("PRNG", () => {
  it("FNV-1a и mulberry32 совпадают с Python-эталоном (scripts/calibrate.py)", () => {
    const testSeed = seed(101002);
    const first = deterministicUnitInterval({
      seed: testSeed,
      levelId: "level-01",
      scenarioId: "main",
      simulationIndex: 0,
      unitId: "player",
      attackIndex: 1,
    });
    const last = deterministicUnitInterval({
      seed: testSeed,
      levelId: "level-01",
      scenarioId: "main",
      simulationIndex: 999,
      unitId: "enemy",
      attackIndex: 7,
    });
    expect(hashKey("101002:level-01:main:0:player:1")).toBe(1658861096);
    expect(first).toBe(0.48527152370661497);
    expect(last).toBe(0.11164264939725399);
  });

  it("randomMultiplier — линейная интерполяция U(min, max)", () => {
    const parts = {
      seed: seed(107001),
      levelId: "level-07",
      scenarioId: "main",
      simulationIndex: 42,
      unitId: "player",
      attackIndex: 3,
    };
    const u = deterministicUnitInterval(parts);
    expect(u).toBe(0.8620222103781998);
    const r = randomMultiplier(parts, 0.75, 1.25);
    expect(r).toBe(0.75 + 0.5 * u);
    expect(r).toBeGreaterThanOrEqual(0.75);
    expect(r).toBeLessThan(1.25);
  });

  it("ключ собирается из (Seed, Level, Scenario, Simulation, Unit, AttackIndex)", () => {
    expect(
      randomKey({
        seed: seed(1),
        levelId: "level-02",
        scenarioId: "main",
        simulationIndex: 5,
        unitId: "player",
        attackIndex: 2,
      }),
    ).toBe("1:level-02:main:5:player:2");
  });

  it("mulberry32 детерминирован при одинаковом seed", () => {
    const first = mulberry32(123);
    const second = mulberry32(123);
    for (let i = 0; i < 10; i += 1) {
      const a = first();
      const b = second();
      expect(a).toBe(b);
      expect(a).toBeGreaterThanOrEqual(0);
      expect(a).toBeLessThan(1);
    }
  });
});
