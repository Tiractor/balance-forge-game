/**
 * Формулы боевого ядра (LDD v0.2 §1.4, AGENTS §7).
 * Запрещены Math.pow/log/exp — только арифметика и floor/max.
 * Порядок операций важен для побитового совпадения с Python-эталоном.
 */

/** DEF_eff = DEF * (1 - PEN) (LDD §2.2 / AGENTS §7). */
export function effectiveDefense(defense: number, armorPenetration: number): number {
  return defense * (1 - armorPenetration);
}

/**
 * Damage = max(1, floor(ATK * 100 / (100 + DEF_eff) * R)).
 * Порядок вычисления: (ATK * 100) / (100 + DEF_eff), затем * R.
 */
export function baseDamage(
  attack: number,
  defense: number,
  armorPenetration: number,
  multiplier: number,
): number {
  return Math.max(
    1,
    Math.floor(((attack * 100) / (100 + effectiveDefense(defense, armorPenetration))) * multiplier),
  );
}

/** Combo (Duelist): каждая 3-я атака; множитель после базового урона, затем floor. */
export function applyCombo(damage: number): number {
  return Math.max(1, Math.floor(damage * 1.2));
}

/**
 * Fortify (Guardian): урон уменьшается на 25%, снижение округляется вниз.
 * Решение владельца продукта: damage - floor(damage * 0.25).
 */
export function applyFortify(damage: number): number {
  return Math.max(1, damage - Math.floor(damage * 0.25));
}
