import { randomMultiplier } from "@/domain/prng/random-provider";
import type { Seed } from "@/domain/types/brands";
import {
  type CombatUnit,
  MAX_ROUNDS,
  type RunnerOptions,
  type SimulationAccumulator,
} from "@/domain/types/simulation";
import { applyCombo, applyFortify, baseDamage } from "./damage";

interface AttackContext {
  seed: Seed;
  levelId: string;
  scenarioId: string;
  simulationIndex: number;
  rRange: readonly [number, number];
}

/** Детали одного удара (используются для Combat Log, LDD v0.3.2). */
export interface AttackDetail {
  rng: number;
  baseDamage: number;
  comboApplied: boolean;
  fortifyApplied: boolean;
  damage: number;
}

/**
 * Один удар атакующего по защитнику.
 * Порядок правил: базовый урон -> Combo (каждая 3-я атака) -> Fortify (цель).
 * Fortify проверяется перед атакой по текущему HP цели (LDD v0.2, Уровень 5).
 */
function performAttack(
  attacker: CombatUnit,
  defender: CombatUnit,
  defenderCurrentHp: number,
  defenderFortifyUsed: boolean,
  attackIndex: number,
  ctx: AttackContext,
): { damage: number; fortifyUsed: boolean; detail: AttackDetail } {
  const multiplier = randomMultiplier(
    {
      seed: ctx.seed,
      levelId: ctx.levelId,
      scenarioId: ctx.scenarioId,
      simulationIndex: ctx.simulationIndex,
      unitId: attacker.id,
      attackIndex,
    },
    ctx.rRange[0],
    ctx.rRange[1],
  );
  const base = baseDamage(
    attacker.stats.attack,
    defender.stats.defense,
    attacker.stats.armorPenetration,
    multiplier,
  );
  let damage = base;
  const comboApplied = attacker.passiveAbility === "combo" && attackIndex % 3 === 0;
  if (comboApplied) {
    damage = applyCombo(damage);
  }
  let fortifyUsed = defenderFortifyUsed;
  const fortifyApplied =
    defender.passiveAbility === "fortify" &&
    !fortifyUsed &&
    defenderCurrentHp <= defender.stats.hp * 0.5;
  if (fortifyApplied) {
    damage = applyFortify(damage);
    fortifyUsed = true;
  }
  return {
    damage,
    fortifyUsed,
    detail: { rng: multiplier, baseDamage: base, comboApplied, fortifyApplied, damage },
  };
}

function createEmptyAccumulator(
  simulations: number,
  seed: Seed,
  unitIds: readonly string[],
): SimulationAccumulator {
  const damageDealt: Record<string, number> = {};
  const damageReceived: Record<string, number> = {};
  const attacksByUnit: Record<string, number> = {};
  const hitsTakenByUnit: Record<string, number> = {};
  for (const unitId of unitIds) {
    damageDealt[unitId] = 0;
    damageReceived[unitId] = 0;
    attacksByUnit[unitId] = 0;
    hitsTakenByUnit[unitId] = 0;
  }
  return {
    totalSimulations: simulations,
    wins: 0,
    losses: 0,
    draws: 0,
    rounds: [],
    ttkSum: 0,
    totalDamage: 0,
    totalAttacks: 0,
    seed,
    ttkValues: [],
    damageDealt,
    damageReceived,
    attacksByUnit,
    hitsTakenByUnit,
  };
}

/**
 * Полноценное сражение 1v1 (AGENTS §7, LDD v0.2 §1.3–1.4).
 * Первый участник — с большей SPD; при равной SPD — юнит A (первый в конфигурации сценария).
 * Максимум 30 раундов, иначе ничья.
 */
export function simulateDuel(
  unitA: CombatUnit,
  unitB: CombatUnit,
  options: RunnerOptions,
): SimulationAccumulator {
  const { levelId, scenarioId, simulations, seed, rRange } = options;
  const batchSize = options.batchSize ?? 250;
  const acc = createEmptyAccumulator(simulations, seed, [unitA.id, unitB.id]);
  const order: readonly ("a" | "b")[] =
    unitA.stats.speed >= unitB.stats.speed ? ["a", "b"] : ["b", "a"];

  for (let simulationIndex = 0; simulationIndex < simulations; simulationIndex += 1) {
    let hpA = unitA.stats.hp;
    let hpB = unitB.stats.hp;
    let attacksA = 0;
    let attacksB = 0;
    let fortifyA = false;
    let fortifyB = false;
    let round = 0;
    const ctx: AttackContext = { seed, levelId, scenarioId, simulationIndex, rRange };

    while (hpA > 0 && hpB > 0 && round < MAX_ROUNDS) {
      round += 1;
      for (const side of order) {
        if (hpA <= 0 || hpB <= 0) {
          break;
        }
        if (side === "a") {
          attacksA += 1;
          const outcome = performAttack(unitA, unitB, hpB, fortifyB, attacksA, ctx);
          hpB -= outcome.damage;
          fortifyB = outcome.fortifyUsed;
          acc.totalDamage += outcome.damage;
          acc.totalAttacks += 1;
          acc.damageDealt[unitA.id] += outcome.damage;
          acc.attacksByUnit[unitA.id] += 1;
          acc.damageReceived[unitB.id] += outcome.damage;
          acc.hitsTakenByUnit[unitB.id] += 1;
        } else {
          attacksB += 1;
          const outcome = performAttack(unitB, unitA, hpA, fortifyA, attacksB, ctx);
          hpA -= outcome.damage;
          fortifyA = outcome.fortifyUsed;
          acc.damageDealt[unitB.id] += outcome.damage;
          acc.attacksByUnit[unitB.id] += 1;
          acc.damageReceived[unitA.id] += outcome.damage;
          acc.hitsTakenByUnit[unitA.id] += 1;
        }
      }
    }

    acc.rounds.push(round);
    acc.ttkSum += attacksA;
    acc.ttkValues.push(attacksA);
    if (hpB <= 0 && hpA > 0) {
      acc.wins += 1;
    } else if (hpA <= 0 && hpB > 0) {
      acc.losses += 1;
    } else {
      acc.draws += 1;
    }

    if (
      options.onBatch &&
      ((simulationIndex + 1) % batchSize === 0 || simulationIndex + 1 === simulations)
    ) {
      options.onBatch(simulationIndex + 1);
    }
  }

  return acc;
}

/**
 * Тренировочный стенд: Dummy или Damage Turret (LDD v0.1 §3.3, LDD v0.2 §1.3).
 * Атакующий бьёт цель до уничтожения; ограничение 30 раундов не применяется.
 * Для dummy цель не атакует и passiveAbility = 'none'; для турели цель может иметь Fortify.
 */
export function simulateStand(
  attacker: CombatUnit,
  target: CombatUnit,
  options: RunnerOptions,
): SimulationAccumulator {
  const { levelId, scenarioId, simulations, seed, rRange } = options;
  const batchSize = options.batchSize ?? 250;
  const acc = createEmptyAccumulator(simulations, seed, [attacker.id, target.id]);

  for (let simulationIndex = 0; simulationIndex < simulations; simulationIndex += 1) {
    let hp = target.stats.hp;
    let attacks = 0;
    let fortifyUsed = false;
    const ctx: AttackContext = { seed, levelId, scenarioId, simulationIndex, rRange };

    while (hp > 0) {
      attacks += 1;
      const outcome = performAttack(attacker, target, hp, fortifyUsed, attacks, ctx);
      hp -= outcome.damage;
      fortifyUsed = outcome.fortifyUsed;
      acc.totalDamage += outcome.damage;
      acc.totalAttacks += 1;
      acc.damageDealt[attacker.id] += outcome.damage;
      acc.attacksByUnit[attacker.id] += 1;
      acc.damageReceived[target.id] += outcome.damage;
      acc.hitsTakenByUnit[target.id] += 1;
    }

    acc.rounds.push(attacks);
    acc.ttkSum += attacks;
    acc.ttkValues.push(attacks);

    if (
      options.onBatch &&
      ((simulationIndex + 1) % batchSize === 0 || simulationIndex + 1 === simulations)
    ) {
      options.onBatch(simulationIndex + 1);
    }
  }

  return acc;
}

/** Одна запись журнала боя (Combat Log, LDD v0.3.2). */
export interface CombatLogEntry {
  round: number;
  actorId: string;
  targetId: string;
  attackIndex: number;
  attack: number;
  defense: number;
  armorPenetration: number;
  rng: number;
  baseDamage: number;
  comboApplied: boolean;
  fortifyApplied: boolean;
  damage: number;
  targetHpBefore: number;
  targetHpAfter: number;
}

export interface DetailedDuelResult {
  winner: "a" | "b" | "draw";
  rounds: number;
  entries: CombatLogEntry[];
  remainingHp: { a: number; b: number };
}

export interface DetailedDuelOptions {
  levelId: string;
  scenarioId: string;
  simulationIndex: number;
  seed: Seed;
  rRange: readonly [number, number];
}

/**
 * Детальный журнал одного боя для конкретного simIndex (LDD v0.3.2).
 * Ключи RNG и правила совпадают с simulateDuel, поэтому исход боя равен
 * исходу соответствующей симуляции серии.
 */
export function simulateDetailedDuel(
  unitA: CombatUnit,
  unitB: CombatUnit,
  options: DetailedDuelOptions,
): DetailedDuelResult {
  const { levelId, scenarioId, simulationIndex, seed, rRange } = options;
  const order: readonly ("a" | "b")[] =
    unitA.stats.speed >= unitB.stats.speed ? ["a", "b"] : ["b", "a"];
  const ctx: AttackContext = { seed, levelId, scenarioId, simulationIndex, rRange };
  const entries: CombatLogEntry[] = [];
  let hpA = unitA.stats.hp;
  let hpB = unitB.stats.hp;
  let attacksA = 0;
  let attacksB = 0;
  let fortifyA = false;
  let fortifyB = false;
  let round = 0;

  while (hpA > 0 && hpB > 0 && round < MAX_ROUNDS) {
    round += 1;
    for (const side of order) {
      if (hpA <= 0 || hpB <= 0) {
        break;
      }
      if (side === "a") {
        attacksA += 1;
        const hpBefore = hpB;
        const outcome = performAttack(unitA, unitB, hpB, fortifyB, attacksA, ctx);
        hpB -= outcome.damage;
        fortifyB = outcome.fortifyUsed;
        entries.push({
          round,
          actorId: unitA.id,
          targetId: unitB.id,
          attackIndex: attacksA,
          attack: unitA.stats.attack,
          defense: unitB.stats.defense,
          armorPenetration: unitA.stats.armorPenetration,
          rng: outcome.detail.rng,
          baseDamage: outcome.detail.baseDamage,
          comboApplied: outcome.detail.comboApplied,
          fortifyApplied: outcome.detail.fortifyApplied,
          damage: outcome.damage,
          targetHpBefore: hpBefore,
          targetHpAfter: hpB,
        });
      } else {
        attacksB += 1;
        const hpBefore = hpA;
        const outcome = performAttack(unitB, unitA, hpA, fortifyA, attacksB, ctx);
        hpA -= outcome.damage;
        fortifyA = outcome.fortifyUsed;
        entries.push({
          round,
          actorId: unitB.id,
          targetId: unitA.id,
          attackIndex: attacksB,
          attack: unitB.stats.attack,
          defense: unitA.stats.defense,
          armorPenetration: unitB.stats.armorPenetration,
          rng: outcome.detail.rng,
          baseDamage: outcome.detail.baseDamage,
          comboApplied: outcome.detail.comboApplied,
          fortifyApplied: outcome.detail.fortifyApplied,
          damage: outcome.damage,
          targetHpBefore: hpBefore,
          targetHpAfter: hpA,
        });
      }
    }
  }

  let winner: "a" | "b" | "draw" = "draw";
  if (hpB <= 0 && hpA > 0) {
    winner = "a";
  } else if (hpA <= 0 && hpB > 0) {
    winner = "b";
  }
  return { winner, rounds: round, entries, remainingHp: { a: hpA, b: hpB } };
}
