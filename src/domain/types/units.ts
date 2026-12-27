import { type Fraction, fraction } from "./brands";

export type StatKey = "hp" | "attack" | "defense" | "speed" | "armorPenetration";

export const STAT_KEYS: readonly StatKey[] = [
  "hp",
  "attack",
  "defense",
  "speed",
  "armorPenetration",
];

export const STAT_LABELS: Record<StatKey, string> = {
  hp: "HP",
  attack: "ATK",
  defense: "DEF",
  speed: "SPD",
  armorPenetration: "PEN",
};

/**
 * Общие допустимые диапазоны (LDD v0.2 §1.1, GDD §4.1): DEF 0–60.
 * Для стендов допускаются attack = 0 и speed = 0 (сущность не атакует / не двигается).
 */
export const STAT_GLOBAL_RANGES: Record<StatKey, { min: number; max: number }> = {
  hp: { min: 1, max: 250 },
  attack: { min: 0, max: 40 },
  defense: { min: 0, max: 60 },
  speed: { min: 0, max: 20 },
  armorPenetration: { min: 0, max: 0.5 },
};

export type UnitType = "player" | "enemy" | "dummy" | "turret" | "class";

export type PassiveAbility = "none" | "fortify" | "combo";

export interface UnitStats {
  hp: number;
  attack: number;
  defense: number;
  speed: number;
  armorPenetration: Fraction;
}

export interface UnitDefinition {
  id: string;
  name: string;
  unitType: UnitType;
  stats: UnitStats;
  passiveAbility: PassiveAbility;
}

export function cloneStats(stats: UnitStats): UnitStats {
  return {
    hp: stats.hp,
    attack: stats.attack,
    defense: stats.defense,
    speed: stats.speed,
    armorPenetration: stats.armorPenetration,
  };
}

export function cloneUnit(unit: UnitDefinition): UnitDefinition {
  return {
    id: unit.id,
    name: unit.name,
    unitType: unit.unitType,
    stats: cloneStats(unit.stats),
    passiveAbility: unit.passiveAbility,
  };
}

export function getUnitStat(stats: UnitStats, stat: StatKey): number {
  return stats[stat];
}

export function setUnitStat(stats: UnitStats, stat: StatKey, value: number): void {
  switch (stat) {
    case "hp":
      stats.hp = value;
      break;
    case "attack":
      stats.attack = value;
      break;
    case "defense":
      stats.defense = value;
      break;
    case "speed":
      stats.speed = value;
      break;
    case "armorPenetration":
      stats.armorPenetration = fraction(value);
      break;
  }
}
