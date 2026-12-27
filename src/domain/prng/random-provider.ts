import type { Seed } from "@/domain/types/brands";

const FNV_OFFSET_BASIS = 2166136261;
const FNV_PRIME = 16777619;
const UINT32_RANGE = 4294967296;

/**
 * FNV-1a 32-bit поверх ASCII-строки ключа.
 * Тот же алгоритм реализован в scripts/calibrate.py — менять синхронно!
 */
export function hashKey(key: string): number {
  let hash = FNV_OFFSET_BASIS >>> 0;
  for (let i = 0; i < key.length; i += 1) {
    hash ^= key.charCodeAt(i);
    hash = Math.imul(hash, FNV_PRIME) >>> 0;
  }
  return hash >>> 0;
}

/** mulberry32 — детерминированный PRNG (AGENTS §8). Возвращает u ∈ [0, 1). */
export function mulberry32(seed32: number): () => number {
  let state = seed32 | 0;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / UINT32_RANGE;
  };
}

export interface RandomKeyParts {
  seed: Seed;
  levelId: string;
  scenarioId: string;
  simulationIndex: number;
  unitId: string;
  attackIndex: number;
}

/**
 * Ключ случайного числа: (Seed, Level, Scenario, Simulation, Unit, AttackIndex)
 * из LDD v0.2 §1.4. Общие случайные числа (CRN) для сравнения конфигураций.
 */
export function randomKey(parts: RandomKeyParts): string {
  return `${parts.seed}:${parts.levelId}:${parts.scenarioId}:${parts.simulationIndex}:${parts.unitId}:${parts.attackIndex}`;
}

/** Детерминированное u ∈ [0, 1) для ключа, не зависящее от порядка вызовов. */
export function deterministicUnitInterval(parts: RandomKeyParts): number {
  return mulberry32(hashKey(randomKey(parts)))();
}

/** Случайный множитель R ~ U(min, max) для конкретного ключа. */
export function randomMultiplier(parts: RandomKeyParts, min: number, max: number): number {
  return min + (max - min) * deterministicUnitInterval(parts);
}
