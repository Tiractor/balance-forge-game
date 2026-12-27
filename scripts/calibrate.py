#!/usr/bin/env python
"""Офлайн-калибратор Balance Forge (LDD v0.2 §5, AGENTS §15).

Скрипт:
  1) реализует эталонный симулятор на NumPy, побитово совпадающий с TS-ядром;
  2) калибрует эталоны (minCost / jReference / costReference) в JSON уровней;
  3) генерирует golden-векторы в tests/golden/*.json;
  4) проверяет достижимость звёздных условий всех уровней.

Запуск:  python scripts/calibrate.py
"""
from __future__ import annotations

import json
import math
import random
import sys
import time
from itertools import product
from pathlib import Path
from typing import Any

import numpy as np

ROOT = Path(__file__).resolve().parent.parent
LEVELS_DIR = ROOT / "src" / "data" / "levels"
GOLDEN_DIR = ROOT / "tests" / "golden"

MAX_ROUNDS = 30
WILSON_Z = 1.96
UINT32 = 0xFFFFFFFF
FNV_OFFSET = 2166136261
FNV_PRIME = 16777619
EPS = 1e-6


# ---------------------------------------------------------------------------
# PRNG: FNV-1a + mulberry32 (точный порт src/domain/prng/random-provider.ts)
# ---------------------------------------------------------------------------


def hash_key(key: str) -> int:
    h = FNV_OFFSET
    for byte in key.encode("utf-8"):
        h ^= byte
        h = (h * FNV_PRIME) & UINT32
    return h


def mulberry32_u01(seed32: int) -> float:
    """Первый выход mulberry32. Все операции — 32-битные беззнаковые (как в JS)."""
    a = seed32 & UINT32
    a = (a + 0x6D2B79F5) & UINT32
    t = ((a ^ (a >> 15)) * (1 | a)) & UINT32
    t = ((((t + (((t ^ (t >> 7)) * (61 | t)) & UINT32)) & UINT32) ^ t)) & UINT32
    return ((t ^ (t >> 14)) & UINT32) / 4294967296.0


class RandomBank:
    """Кэш матриц случайных множителей R[simIndex, attackIndex].

    Ключ R зависит только от (seed, levelId, scenarioId, simIndex, unitId, attackIndex),
    поэтому матрицы переиспользуются между конфигурациями (Common Random Numbers).
    """

    def __init__(self) -> None:
        self._cache: dict[tuple[Any, ...], np.ndarray] = {}

    def matrix(
        self,
        seed: int,
        level_id: str,
        scenario_id: str,
        n: int,
        unit_id: str,
        r_range: tuple[float, float],
        max_k: int,
    ) -> np.ndarray:
        key = (seed, level_id, scenario_id, n, unit_id, r_range[0], r_range[1])
        cached = self._cache.get(key)
        if cached is not None and cached.shape[1] > max_k:
            return cached
        cap = min(251, max(max_k, 24))
        arr = np.zeros((n, cap + 1), dtype=np.float64)
        rmin, rmax = r_range
        span = rmax - rmin
        for i in range(n):
            prefix = f"{seed}:{level_id}:{scenario_id}:{i}:{unit_id}:"
            for k in range(1, cap + 1):
                arr[i, k] = rmin + span * mulberry32_u01(hash_key(prefix + str(k)))
        self._cache[key] = arr
        return arr


# ---------------------------------------------------------------------------
# Статистика и сборка SimulationResult (порт build-result.ts / statistics.ts)
# ---------------------------------------------------------------------------


def wilson_lower_upper(win_rate: float, n: int) -> tuple[float, float]:
    z = WILSON_Z
    z2 = z * z
    p = win_rate
    denom = 1 + z2 / n
    center = (p + z2 / (2 * n)) / denom
    half = (z * math.sqrt((p * (1 - p)) / n + z2 / (4 * n * n))) / denom
    lower = min(1.0, max(0.0, center - half))
    upper = min(1.0, max(0.0, center + half))
    return lower, upper


def build_result(raw: dict[str, Any], seed: int) -> dict[str, Any]:
    rounds = raw["rounds"]
    n = int(rounds.shape[0])
    wins, losses, draws = int(raw["wins"]), int(raw["losses"]), int(raw["draws"])
    win_rate = wins / n
    loss_rate = losses / n
    draw_rate = draws / n

    rounds_list = [int(value) for value in rounds.tolist()]
    total_rounds = 0
    for value in rounds_list:
        total_rounds += value
    average_rounds = total_rounds / n
    average_ttk = raw["ttk_sum"] / n
    average_damage = raw["total_damage"] / raw["total_attacks"] if raw["total_attacks"] > 0 else 0.0

    if n < 2:
        standard_deviation = 0.0
    else:
        acc = 0.0
        for value in rounds_list:
            diff = value - average_rounds
            acc += diff * diff
        standard_deviation = math.sqrt(acc / (n - 1))

    # v0.3: распределение TTK (LDD v0.3.1) — тот же порядок операций, что в build-result.ts.
    ttk_values = [int(value) for value in raw["ttk_values"]]
    if ttk_values:
        ttk_min = min(ttk_values)
        ttk_max = max(ttk_values)
        ttk_sum = 0
        for value in ttk_values:
            ttk_sum += value
        ttk_mean = ttk_sum / len(ttk_values)
    else:
        ttk_min = 0
        ttk_max = 0
        ttk_mean = 0.0
    ttk_n = len(ttk_values)
    if ttk_n < 2:
        ttk_std_dev = 0.0
    else:
        ttk_acc = 0.0
        for value in ttk_values:
            diff = value - ttk_mean
            ttk_acc += diff * diff
        ttk_std_dev = math.sqrt(ttk_acc / (ttk_n - 1))
    histogram_counts: dict[int, int] = {}
    for value in ttk_values:
        histogram_counts[value] = histogram_counts.get(value, 0) + 1
    ttk_histogram = [
        {"attacks": attacks, "count": histogram_counts[attacks]}
        for attacks in sorted(histogram_counts)
    ]

    lower, upper = wilson_lower_upper(win_rate, n)
    return {
        "totalSimulations": n,
        "wins": wins,
        "losses": losses,
        "draws": draws,
        "winRate": win_rate,
        "lossRate": loss_rate,
        "drawRate": draw_rate,
        "averageRounds": average_rounds,
        "averageTtk": average_ttk,
        "averageDamage": average_damage,
        "standardDeviation": standard_deviation,
        "confidenceIntervalLower": lower,
        "confidenceIntervalUpper": upper,
        "seed": seed,
        "averageDamageDealtByUnitId": raw["average_damage_dealt"],
        "averageDamageReceivedByUnitId": raw["average_damage_received"],
        "ttkMin": ttk_min,
        "ttkMax": ttk_max,
        "ttkMean": ttk_mean,
        "ttkStdDev": ttk_std_dev,
        "ttkHistogram": ttk_histogram,
    }


# ---------------------------------------------------------------------------
# Векторный симулятор (порт src/domain/combat/combat.ts)
# ---------------------------------------------------------------------------


def _factor(attack: float, defense: float, armor_penetration: float) -> float:
    return (attack * 100) / (100 + defense * (1 - armor_penetration))


def _min_damage(factor: float, rmin: float, fortify_possible: bool) -> int:
    value = max(1, math.floor(factor * rmin))
    if fortify_possible:
        value = max(1, value - math.floor(value * 0.25))
    return value


def _attack_cap(defender_hp: int, min_damage: int) -> int:
    return int(math.ceil(defender_hp / min_damage)) + 2


def _apply_combo_np(dmg: np.ndarray, combo_mask: np.ndarray) -> np.ndarray:
    if not combo_mask.any():
        return dmg
    boosted = np.maximum(1, np.floor(dmg.astype(np.float64) * 1.2)).astype(np.int64)
    return np.where(combo_mask, boosted, dmg)


def _apply_fortify_np(dmg: np.ndarray, fort_mask: np.ndarray) -> np.ndarray:
    if not fort_mask.any():
        return dmg
    reduced = np.maximum(1, dmg - np.floor(dmg.astype(np.float64) * 0.25).astype(np.int64))
    return np.where(fort_mask, reduced, dmg)


def _one_side_attack(
    attacker: dict[str, Any],
    defender: dict[str, Any],
    factor: float,
    r_matrix: np.ndarray,
    att_hp: np.ndarray,
    def_hp: np.ndarray,
    att_k: np.ndarray,
    def_fort: np.ndarray,
    def_hp_max: int,
) -> tuple[int, int]:
    """Один удар атакующего по всем ещё живым парам; мутирует hp/счётчики."""
    mask = (att_hp > 0) & (def_hp > 0)
    if not mask.any():
        return 0, 0
    idx = np.nonzero(mask)[0]
    att_k[idx] += 1
    kk = att_k[idx]
    if int(kk.max()) >= r_matrix.shape[1]:
        raise RuntimeError("RandomBank: недостаточно колонок случайных значений")
    r = r_matrix[idx, kk]
    dmg = np.maximum(1, np.floor(factor * r)).astype(np.int64)
    if attacker.get("passiveAbility", "none") == "combo":
        dmg = _apply_combo_np(dmg, (kk % 3) == 0)
    if defender.get("passiveAbility", "none") == "fortify":
        trig = (~def_fort[idx]) & (def_hp[idx] <= def_hp_max * 0.5)
        if trig.any():
            dmg = _apply_fortify_np(dmg, trig)
            def_fort[idx[trig]] = True
    def_hp[idx] -= dmg
    return int(dmg.sum()), int(idx.shape[0])


def simulate_duel_np(
    bank: RandomBank,
    level_id: str,
    scenario: dict[str, Any],
    seed: int,
    n: int,
    r_range: tuple[float, float],
) -> dict[str, Any]:
    a, b = scenario["a"], scenario["b"]
    a_stats, b_stats = a["stats"], b["stats"]
    hp_a_max, hp_b_max = int(a_stats["hp"]), int(b_stats["hp"])
    factor_a = _factor(a_stats["attack"], b_stats["defense"], a_stats["armorPenetration"])
    factor_b = _factor(b_stats["attack"], a_stats["defense"], b_stats["armorPenetration"])
    min_a = _min_damage(factor_a, r_range[0], b.get("passiveAbility", "none") == "fortify")
    min_b = _min_damage(factor_b, r_range[0], a.get("passiveAbility", "none") == "fortify")
    cap_a = _attack_cap(hp_b_max, min_a)
    cap_b = _attack_cap(hp_a_max, min_b)
    r_a = bank.matrix(seed, level_id, scenario["scenarioId"], n, a["id"], r_range, cap_a)
    r_b = bank.matrix(seed, level_id, scenario["scenarioId"], n, b["id"], r_range, cap_b)

    hp_a = np.full(n, hp_a_max, dtype=np.int64)
    hp_b = np.full(n, hp_b_max, dtype=np.int64)
    k_a = np.zeros(n, dtype=np.int64)
    k_b = np.zeros(n, dtype=np.int64)
    fort_a = np.zeros(n, dtype=bool)
    fort_b = np.zeros(n, dtype=bool)
    rounds = np.zeros(n, dtype=np.int64)
    total_damage_a = 0
    total_attacks_a = 0
    total_damage_b = 0
    total_attacks_b = 0

    order = ("a", "b") if a_stats["speed"] >= b_stats["speed"] else ("b", "a")
    for _ in range(MAX_ROUNDS):
        alive = (hp_a > 0) & (hp_b > 0)
        if not alive.any():
            break
        rounds[alive] += 1
        for side in order:
            if side == "a":
                damage, attacks = _one_side_attack(
                    a, b, factor_a, r_a, hp_a, hp_b, k_a, fort_b, hp_b_max
                )
                total_damage_a += damage
                total_attacks_a += attacks
            else:
                damage, attacks = _one_side_attack(
                    b, a, factor_b, r_b, hp_b, hp_a, k_b, fort_a, hp_a_max
                )
                total_damage_b += damage
                total_attacks_b += attacks

    wins = int(np.count_nonzero((hp_b <= 0) & (hp_a > 0)))
    losses = int(np.count_nonzero((hp_a <= 0) & (hp_b > 0)))
    draws = n - wins - losses
    a_dealt = total_damage_a / total_attacks_a if total_attacks_a > 0 else 0.0
    b_dealt = total_damage_b / total_attacks_b if total_attacks_b > 0 else 0.0
    return {
        "wins": wins,
        "losses": losses,
        "draws": draws,
        "rounds": rounds,
        "ttk_sum": int(k_a.sum()),
        "ttk_values": k_a,
        "total_damage": total_damage_a,
        "total_attacks": total_attacks_a,
        "average_damage_dealt": {a["id"]: a_dealt, b["id"]: b_dealt},
        "average_damage_received": {a["id"]: b_dealt, b["id"]: a_dealt},
    }


def simulate_stand_np(
    bank: RandomBank,
    level_id: str,
    scenario: dict[str, Any],
    seed: int,
    n: int,
    r_range: tuple[float, float],
) -> dict[str, Any]:
    attacker, target = scenario["a"], scenario["b"]
    a_stats, t_stats = attacker["stats"], target["stats"]
    factor = _factor(a_stats["attack"], t_stats["defense"], a_stats["armorPenetration"])
    min_dmg = _min_damage(
        factor, r_range[0], target.get("passiveAbility", "none") == "fortify"
    )
    cap = _attack_cap(int(t_stats["hp"]), min_dmg)
    r_att = bank.matrix(seed, level_id, scenario["scenarioId"], n, attacker["id"], r_range, cap)

    hp = np.full(n, int(t_stats["hp"]), dtype=np.int64)
    k = np.zeros(n, dtype=np.int64)
    fort_used = np.zeros(n, dtype=bool)
    combo = attacker.get("passiveAbility", "none") == "combo"
    fort = target.get("passiveAbility", "none") == "fortify"
    total_damage = 0
    total_attacks = 0
    while True:
        mask = hp > 0
        if not mask.any():
            break
        idx = np.nonzero(mask)[0]
        k[idx] += 1
        kk = k[idx]
        if int(kk.max()) >= r_att.shape[1]:
            raise RuntimeError("RandomBank: недостаточно колонок случайных значений")
        r = r_att[idx, kk]
        dmg = np.maximum(1, np.floor(factor * r)).astype(np.int64)
        if combo:
            dmg = _apply_combo_np(dmg, (kk % 3) == 0)
        if fort:
            trig = (~fort_used[idx]) & (hp[idx] <= t_stats["hp"] * 0.5)
            if trig.any():
                dmg = _apply_fortify_np(dmg, trig)
                fort_used[idx[trig]] = True
        hp[idx] -= dmg
        total_damage += int(dmg.sum())
        total_attacks += int(idx.shape[0])
    average = total_damage / total_attacks if total_attacks > 0 else 0.0
    return {
        "wins": 0,
        "losses": 0,
        "draws": 0,
        "rounds": k,
        "ttk_sum": int(k.sum()),
        "ttk_values": k,
        "total_damage": total_damage,
        "total_attacks": total_attacks,
        "average_damage_dealt": {attacker["id"]: average, target["id"]: 0.0},
        "average_damage_received": {attacker["id"]: 0.0, target["id"]: average},
    }


def apply_derived(
    task: dict[str, Any], config: dict[str, dict[str, float]]
) -> dict[str, dict[str, float]]:
    """v0.3: производные характеристики (derivedDefense, LDD v0.3.4)."""
    for unit in task["units"]:
        derived = unit.get("derivedDefense")
        if not derived:
            continue
        source = config.get(derived["unitId"])
        own = config.get(unit["id"])
        if source is None or own is None:
            continue
        own["defense"] = min(60, max(0, source["defense"] + derived["offset"]))
    return config


def resolve_scenarios(
    task: dict[str, Any], config: dict[str, dict[str, float]]
) -> list[dict[str, Any]]:
    units_by_id = {unit["id"]: unit for unit in task["units"]}
    config = apply_derived(task, {uid: dict(stats) for uid, stats in config.items()})

    def combat_unit(unit_id: str) -> dict[str, Any]:
        unit = units_by_id[unit_id]
        return {
            "id": unit["id"],
            "stats": config[unit_id],
            "passiveAbility": unit.get("passiveAbility", "none"),
        }

    scenario = task["scenario"]
    kind = scenario["kind"]
    if kind == "duel":
        return [{
            "scenarioId": "main",
            "kind": "duel",
            "a": combat_unit(scenario["a"]),
            "b": combat_unit(scenario["b"]),
        }]
    if kind == "dummy":
        return [{
            "scenarioId": "main",
            "kind": "dummy",
            "a": combat_unit(scenario["attacker"]),
            "b": combat_unit(scenario["dummy"]),
        }]
    if kind == "turret":
        return [{
            "scenarioId": "main",
            "kind": "turret",
            "a": combat_unit(scenario["turret"]),
            "b": combat_unit(scenario["target"]),
        }]
    if kind == "duel-sequence":
        return [
            {
                "scenarioId": encounter["id"],
                "kind": "duel",
                "a": combat_unit(encounter["a"]),
                "b": combat_unit(encounter["b"]),
            }
            for encounter in scenario["encounters"]
        ]
    if kind == "pvp-matrix":
        return [
            {
                "scenarioId": f"pair:{a}:{b}",
                "kind": "duel",
                "a": combat_unit(a),
                "b": combat_unit(b),
            }
            for a, b in scenario["pairings"]
        ]
    if kind == "pve-matrix":
        out = []
        for class_id in scenario["classes"]:
            for enemy_id in scenario["enemies"]:
                out.append({
                    "scenarioId": f"pair:{class_id}:{enemy_id}",
                    "kind": "duel",
                    "a": combat_unit(class_id),
                    "b": combat_unit(enemy_id),
                })
        return out
    if kind == "scenario-group":
        out = []
        for child in scenario["scenarios"]:
            if child["kind"] == "duel":
                out.append({
                    "scenarioId": child["id"],
                    "kind": "duel",
                    "a": combat_unit(child["a"]),
                    "b": combat_unit(child["b"]),
                })
            else:
                out.append({
                    "scenarioId": child["id"],
                    "kind": "dummy",
                    "a": combat_unit(child["attacker"]),
                    "b": combat_unit(child["dummy"]),
                })
        return out
    raise ValueError(f"Неизвестный вид сценария: {kind}")


def run_scenario(
    bank: RandomBank,
    level_id: str,
    scenario: dict[str, Any],
    seed: int,
    n: int,
    r_range: tuple[float, float],
) -> dict[str, Any]:
    if scenario["kind"] == "duel":
        raw = simulate_duel_np(bank, level_id, scenario, seed, n, r_range)
    else:
        raw = simulate_stand_np(bank, level_id, scenario, seed, n, r_range)
    result = build_result(raw, seed)
    return {
        "scenarioId": scenario["scenarioId"],
        "kind": scenario["kind"],
        "result": result,
        "averageHitsToDefeat": result["averageTtk"],
    }


# ---------------------------------------------------------------------------
# Метрики и проверки (порт src/domain/evaluator/*)
# ---------------------------------------------------------------------------


def compute_cost(task: dict[str, Any], config: dict[str, dict[str, float]]) -> int:
    cost = 0
    units_by_id = {unit["id"]: unit for unit in task["units"]}
    for param in task.get("editableParameters", []):
        unit = units_by_id[param["unitId"]]
        initial = unit["stats"][param["stat"]]
        current = config[param["unitId"]][param["stat"]]
        cost += int(round(abs(current - initial) / param["step"]))
    return cost


def _fill_class_metrics(metrics: dict[str, float], class_values: dict[str, list[float]]) -> None:
    min_value = float("inf")
    max_value = float("-inf")
    for class_id, values in class_values.items():
        total = 0.0
        for value in values:
            total += value
        class_wr = total / len(values)
        metrics[f"classWr.{class_id}"] = class_wr
        min_value = min(min_value, class_wr)
        max_value = max(max_value, class_wr)
    metrics["spread"] = max_value - min_value


def build_metrics(
    task: dict[str, Any],
    config: dict[str, dict[str, float]],
    outcomes: dict[str, dict[str, Any]],
) -> dict[str, float]:
    metrics: dict[str, float] = {"cost": float(compute_cost(task, config))}

    def flat(prefix: str, outcome: dict[str, Any]) -> None:
        result = outcome["result"]
        metrics[prefix + "wr"] = float(result["winRate"])
        metrics[prefix + "lr"] = float(result["lossRate"])
        metrics[prefix + "dr"] = float(result["drawRate"])
        metrics[prefix + "averageRounds"] = float(result["averageRounds"])
        metrics[prefix + "averageTtk"] = float(result["averageTtk"])
        metrics[prefix + "averageDamage"] = float(result["averageDamage"])
        metrics[prefix + "standardDeviation"] = float(result["standardDeviation"])
        metrics[prefix + "ciWidth"] = float(
            result["confidenceIntervalUpper"] - result["confidenceIntervalLower"]
        )
        metrics[prefix + "averageHitsToDefeat"] = float(outcome["averageHitsToDefeat"])
        metrics[prefix + "totalSimulations"] = float(result["totalSimulations"])

    scenario = task["scenario"]
    kind = scenario["kind"]
    if kind in ("duel", "dummy", "turret"):
        outcome = outcomes["main"]
        flat("", outcome)
        metrics["maxDr"] = float(outcome["result"]["drawRate"])
    elif kind == "duel-sequence":
        max_dr = 0.0
        for encounter in scenario["encounters"]:
            outcome = outcomes[encounter["id"]]
            flat(encounter["id"] + ".", outcome)
            max_dr = max(max_dr, float(outcome["result"]["drawRate"]))
        metrics["maxDr"] = max_dr
    elif kind == "scenario-group":
        max_dr = 0.0
        for child in scenario["scenarios"]:
            outcome = outcomes[child["id"]]
            flat(child["id"] + ".", outcome)
            max_dr = max(max_dr, float(outcome["result"]["drawRate"]))
        metrics["maxDr"] = max_dr
    elif kind == "pvp-matrix":
        max_dr = 0.0
        class_values: dict[str, list[float]] = {}
        for id_a, id_b in scenario["pairings"]:
            outcome = outcomes[f"pair:{id_a}:{id_b}"]
            result = outcome["result"]
            metrics[f"pairWr.{id_a}.{id_b}"] = float(result["winRate"])
            metrics[f"pairWr.{id_b}.{id_a}"] = float(result["lossRate"])
            metrics[f"pairDr.{id_a}.{id_b}"] = float(result["drawRate"])
            max_dr = max(max_dr, float(result["drawRate"]))
            class_values.setdefault(id_a, []).append(float(result["winRate"]))
            class_values.setdefault(id_b, []).append(float(result["lossRate"]))
        _fill_class_metrics(metrics, class_values)
        metrics["maxDr"] = max_dr
    elif kind == "pve-matrix":
        max_dr = 0.0
        class_values = {}
        for class_id in scenario["classes"]:
            for enemy_id in scenario["enemies"]:
                outcome = outcomes[f"pair:{class_id}:{enemy_id}"]
                result = outcome["result"]
                metrics[f"pairWr.{class_id}.{enemy_id}"] = float(result["winRate"])
                metrics[f"pairDr.{class_id}.{enemy_id}"] = float(result["drawRate"])
                max_dr = max(max_dr, float(result["drawRate"]))
                class_values.setdefault(class_id, []).append(float(result["winRate"]))
        _fill_class_metrics(metrics, class_values)
        metrics["maxDr"] = max_dr
    else:
        raise ValueError(f"Неизвестный вид сценария: {kind}")
    return metrics


def compute_j(objective: dict[str, Any], metrics: dict[str, float], cost: float) -> float:
    win_term = (metrics.get("wr", 0.0) - objective["targetWinRate"]) / objective["winRateScale"]
    rounds_term = (
        metrics.get("averageRounds", 0.0) - objective["targetRounds"]
    ) / objective["roundsScale"]
    cost_term = cost / objective["costScale"]
    return (
        win_term * win_term
        + rounds_term * rounds_term
        + objective["costWeight"] * (cost_term * cost_term)
    )


def check_passes(
    check: dict[str, Any],
    metrics: dict[str, float],
    config: dict[str, dict[str, float]],
    cost: int,
    references: dict[str, Any],
    objective: float | None,
    ignore_reference_checks: bool = False,
    patch_slots: int = 0,
) -> bool:
    check_type = check["type"]
    if check_type in ("costWithinReference", "objectiveWithinReference") and ignore_reference_checks:
        return True

    def metric(name: str) -> float:
        return metrics[name]

    if check_type == "range":
        actual = metric(check["metric"])
        return check["min"] <= actual <= check["max"]
    if check_type == "atLeast":
        return metric(check["metric"]) >= check["value"]
    if check_type == "atMost":
        return metric(check["metric"]) <= check["value"]
    if check_type == "equals":
        return abs(metric(check["metric"]) - check["value"]) < 1e-9
    if check_type == "allInRange":
        return all(check["min"] <= metric(name) <= check["max"] for name in check["metrics"])
    if check_type == "maxDifference":
        values = [metric(name) for name in check["metrics"]]
        return max(values) - min(values) <= check["value"]
    if check_type == "strictlyDescending":
        values = [metric(name) for name in check["metrics"]]
        return all(values[i] > values[i + 1] for i in range(len(values) - 1))
    if check_type == "unitStatGreater":
        return config[check["unitA"]][check["stat"]] > config[check["unitB"]][check["stat"]]
    if check_type == "unitStatAtLeast":
        return config[check["unit"]][check["stat"]] >= check["value"]
    if check_type == "costAtMost":
        return cost <= check["value"]
    if check_type == "patchSlotsAtMost":
        return patch_slots <= check["value"]
    if check_type == "costWithinReference":
        reference = references.get(check["key"])
        return reference is not None and cost <= reference
    if check_type == "objectiveWithinReference":
        reference = references.get("jReference")
        return (
            reference is not None
            and objective is not None
            and objective <= reference + check["epsilon"]
        )
    raise ValueError(f"Неизвестный тип проверки: {check_type}")


def simulate_task_outcomes(
    bank: RandomBank,
    level: dict[str, Any],
    task: dict[str, Any],
    config: dict[str, dict[str, float]],
    seed: int,
    simulations: int,
) -> dict[str, dict[str, Any]]:
    r_range = (level["simulation"]["rRange"][0], level["simulation"]["rRange"][1])
    outcomes: dict[str, dict[str, Any]] = {}
    for scenario in resolve_scenarios(task, config):
        outcomes[scenario["scenarioId"]] = run_scenario(
            bank, level["levelId"], scenario, seed, simulations, r_range
        )
    return outcomes


def compute_slots(task: dict[str, Any], config: dict[str, dict[str, float]]) -> int:
    """v0.3: Patch Slots — число изменённых редактируемых параметров."""
    slots = 0
    units_by_id = {unit["id"]: unit for unit in task["units"]}
    for param in task.get("editableParameters", []):
        unit = units_by_id[param["unitId"]]
        initial = unit["stats"][param["stat"]]
        current = config[param["unitId"]][param["stat"]]
        if abs(current - initial) > 1e-6:
            slots += 1
    return slots


def evaluate_task_py(
    task: dict[str, Any],
    config: dict[str, dict[str, float]],
    outcomes: dict[str, dict[str, Any]],
    ignore_reference_checks: bool = False,
) -> dict[str, Any]:
    cost = compute_cost(task, config)
    metrics = build_metrics(task, config, outcomes)
    slots = compute_slots(task, config)
    metrics["patchSlots"] = float(slots)
    # В калибровке считаем, что GA и валидация выполнены (условия 1★ уровня 9 не влияют на эталоны).
    metrics["gaCompleted"] = 1.0
    metrics["manualValidated"] = 1.0
    metrics["gaValidated"] = 1.0
    metrics["solutionSelected"] = 1.0
    objective = compute_j(task["objective"], metrics, cost) if task.get("objective") else None
    references = task.get("references", {})
    blocking = all(
        check_passes(
            c, metrics, config, cost, references, objective, ignore_reference_checks, slots
        )
        for c in task.get("constraints", [])
    )

    def tier(name: str) -> bool:
        checks = task["starConditions"].get(name, [])
        return all(
            check_passes(
                c, metrics, config, cost, references, objective, ignore_reference_checks, slots
            )
            for c in checks
        )

    stars = 0
    if blocking and tier("one"):
        stars = 1
        if tier("two"):
            stars = 2
            if tier("three"):
                stars = 3
    return {
        "stars": stars,
        "cost": cost,
        "metrics": metrics,
        "objective": objective,
        "blocking": blocking,
        "tier_one": tier("one"),
        "tier_two": tier("two"),
        "tier_three": tier("three"),
    }


def allowed_values(param: dict[str, Any]) -> list[float]:
    steps = int(round((param["max"] - param["min"]) / param["step"]))
    return [round(param["min"] + index * param["step"], 9) for index in range(steps + 1)]


def initial_config(task: dict[str, Any]) -> dict[str, dict[str, float]]:
    return apply_derived(task, {unit["id"]: dict(unit["stats"]) for unit in task["units"]})


def iter_configs(task: dict[str, Any]):
    params = task.get("editableParameters", [])
    base = initial_config(task)
    if not params:
        yield base
        return
    value_lists = [allowed_values(param) for param in params]
    for combo in product(*value_lists):
        config = {unit_id: dict(stats) for unit_id, stats in base.items()}
        for param, value in zip(params, combo):
            config[param["unitId"]][param["stat"]] = value
        yield apply_derived(task, config)


def all_checks(task: dict[str, Any]) -> list[dict[str, Any]]:
    return (
        task.get("constraints", [])
        + task["starConditions"].get("one", [])
        + task["starConditions"].get("two", [])
        + task["starConditions"].get("three", [])
    )


def uses_reference(task: dict[str, Any], check_type: str, key: str | None = None) -> bool:
    for check in all_checks(task):
        if check["type"] == check_type and (key is None or check.get("key") == key):
            return True
    return False


# ---------------------------------------------------------------------------
# Калибровка эталонов
# ---------------------------------------------------------------------------


def calibrate_enumerated_task(level: dict[str, Any], task: dict[str, Any], bank: RandomBank) -> dict[str, Any]:
    """Полный перебор пространства конфигураций (уровни 1–5)."""
    sim = level["simulation"]
    seed, n = sim["evaluationSeed"], sim["evaluationCount"]
    report: dict[str, Any] = {"configs": 0, "one": 0, "two": 0}
    best_two = None
    best_one = None
    for config in iter_configs(task):
        report["configs"] += 1
        outcomes = simulate_task_outcomes(bank, level, task, config, seed, n)
        ev = evaluate_task_py(task, config, outcomes, ignore_reference_checks=True)
        if ev["blocking"] and ev["tier_one"]:
            report["one"] += 1
            if best_one is None or ev["cost"] < best_one["cost"]:
                best_one = {"cost": ev["cost"], "config": config}
            if ev["tier_two"]:
                report["two"] += 1
                if best_two is None or ev["cost"] < best_two["cost"]:
                    best_two = {"cost": ev["cost"], "config": config}
    if best_two is None:
        raise RuntimeError(f"{level['levelId']}/{task['taskId']}: нет конфигурации для 2 звёзд")
    references = task.setdefault("references", {})
    if uses_reference(task, "costWithinReference", "minCost"):
        references["minCost"] = best_two["cost"]
    elif uses_reference(task, "costWithinReference", "costReference"):
        references["costReference"] = best_two["cost"]

    outcomes = simulate_task_outcomes(bank, level, task, best_two["config"], seed, n)
    final_ev = evaluate_task_py(task, best_two["config"], outcomes)
    cfg0 = initial_config(task)
    ev0 = evaluate_task_py(
        task,
        cfg0,
        simulate_task_outcomes(bank, level, task, cfg0, seed, n),
        ignore_reference_checks=True,
    )
    report["minCost"] = best_two["cost"]
    report["bestConfig"] = best_two["config"]
    report["bestStars"] = final_ev["stars"]
    report["bestMetrics"] = {
        k: (round(v, 6) if isinstance(v, float) else v) for k, v in final_ev["metrics"].items()
    }
    report["initialStars"] = ev0["stars"]
    report["initialOne"] = bool(ev0["blocking"] and ev0["tier_one"])
    return report


def _simulate_task_with_overrides(
    bank: RandomBank,
    level: dict[str, Any],
    task: dict[str, Any],
    config: dict[str, dict[str, float]],
    overrides: dict[str, tuple[int, int]],
) -> dict[str, dict[str, Any]]:
    """v0.3: симуляция задачи с индивидуальными (seed, N) для сценариев (testPlan уровня 7)."""
    sim = level["simulation"]
    r_range = (sim["rRange"][0], sim["rRange"][1])
    outcomes: dict[str, dict[str, Any]] = {}
    for scenario in resolve_scenarios(task, config):
        seed, n = overrides.get(
            scenario["scenarioId"], (sim["evaluationSeed"], sim["evaluationCount"])
        )
        outcomes[scenario["scenarioId"]] = run_scenario(
            bank, level["levelId"], scenario, seed, n, r_range
        )
    return outcomes


def calibrate_level_07(level: dict[str, Any], task: dict[str, Any], bank: RandomBank) -> dict[str, Any]:
    """Уровень 7 (v0.3): распределение QA Credits между тремя сценариями."""
    plan = level["simulation"]["testPlan"]
    config = initial_config(task)
    pilot = plan["pilotN"]
    min_additional = plan["minAdditional"]
    step = plan["allocationStep"]
    budget = plan["budget"]
    scenarios = plan["scenarios"]

    def overrides(alloc: dict[str, int]) -> dict[str, tuple[int, int]]:
        return {
            item["id"]: (item["seed"], pilot + alloc.get(item["id"], min_additional))
            for item in scenarios
        }

    def evaluate(alloc: dict[str, int]) -> dict[str, Any]:
        outcomes = _simulate_task_with_overrides(bank, level, task, config, overrides(alloc))
        return evaluate_task_py(task, config, outcomes, ignore_reference_checks=True)

    def minimal_allocation(tier: str) -> dict[str, int]:
        alloc: dict[str, int] = {}
        for item in scenarios:
            alloc[item["id"]] = min_additional
        for item in scenarios:
            target_key = "ciTwoStars" if tier == "two" else "ciThreeStars"
            target = item.get(target_key)
            if target is None:
                continue
            chosen = None
            candidate = min_additional
            while candidate <= budget:
                trial = dict(alloc)
                trial[item["id"]] = candidate
                metrics = evaluate(trial)["metrics"]
                if metrics[f"{item['id']}.ciWidth"] <= target:
                    chosen = candidate
                    break
                candidate += step
            if chosen is None:
                raise RuntimeError(
                    f"level-07: не удалось достичь CI {target} для сценария {item['id']}"
                )
            alloc[item["id"]] = chosen
        spent = sum(alloc.values())
        if spent > budget:
            raise RuntimeError(f"level-07: распределение {tier} превышает бюджет ({spent} > {budget})")
        return alloc

    warnings: list[str] = []
    rows: list[dict[str, Any]] = []

    one_alloc = {item["id"]: min_additional for item in scenarios}
    ev_one = evaluate(one_alloc)
    rows.append({
        "tier": "one",
        "allocation": one_alloc,
        "spentCredits": sum(one_alloc.values()),
        "stars": ev_one["stars"],
        "metrics": ev_one["metrics"],
    })
    if ev_one["stars"] < 1:
        warnings.append("level-07: 1★ не достигается при минимальном распределении")
        raise RuntimeError("level-07: 1★ не достигается при минимальном распределении")

    two_alloc = minimal_allocation("two")
    ev_two = evaluate(two_alloc)
    rows.append({
        "tier": "two",
        "allocation": two_alloc,
        "spentCredits": sum(two_alloc.values()),
        "stars": ev_two["stars"],
        "metrics": ev_two["metrics"],
    })
    if ev_two["stars"] < 2:
        raise RuntimeError("level-07: 2★ не достигается при распределении minimal_allocation('two')")

    three_alloc = minimal_allocation("three")
    ev_three = evaluate(three_alloc)
    rows.append({
        "tier": "three",
        "allocation": three_alloc,
        "spentCredits": sum(three_alloc.values()),
        "stars": ev_three["stars"],
        "metrics": ev_three["metrics"],
    })
    if ev_three["stars"] < 3:
        raise RuntimeError("level-07: 3★ не достигается при распределении minimal_allocation('three')")

    return {
        "pilotN": pilot,
        "budget": budget,
        "oneAllocation": one_alloc,
        "twoAllocation": two_alloc,
        "bestAllocation": three_alloc,
        "rows": rows,
        "warnings": warnings,
        "bestStars": ev_three["stars"],
        "initialStars": ev_one["stars"],
        "bestMetrics": {
            key: (round(value, 6) if isinstance(value, float) else value)
            for key, value in ev_three["metrics"].items()
        },
    }


def calibrate_level_08(level: dict[str, Any], task: dict[str, Any], bank: RandomBank) -> dict[str, Any]:
    """Уровень 8: три независимых столкновения, перебор по каждому + поиск минимальной суммы."""
    sim = level["simulation"]
    seed, n = sim["evaluationSeed"], sim["evaluationCount"]
    r_range = (sim["rRange"][0], sim["rRange"][1])
    encounters = task["scenario"]["encounters"]
    wr_bounds: dict[str, tuple[float, float]] = {}
    rounds_bounds = (6.0, 8.0)
    budget = None
    for check in all_checks(task):
        if check["type"] == "range" and check["metric"].endswith(".wr"):
            wr_bounds[check["metric"][: -len(".wr")]] = (check["min"], check["max"])
        elif check["type"] == "allInRange" and check["metrics"][0].endswith(".averageRounds"):
            rounds_bounds = (check["min"], check["max"])
        elif check["type"] == "costAtMost":
            budget = check["value"]

    candidate_lists = []
    for encounter in encounters:
        params = [p for p in task["editableParameters"] if p["unitId"] == encounter["b"]]
        base = initial_config(task)
        wr_min, wr_max = wr_bounds[encounter["id"]]
        candidates = []
        for combo in product(*[allowed_values(p) for p in params]):
            config = {uid: dict(stats) for uid, stats in base.items()}
            for param, value in zip(params, combo):
                config[param["unitId"]][param["stat"]] = value
            scenarios = resolve_scenarios(task, config)
            scenario = next(s for s in scenarios if s["scenarioId"] == encounter["id"])
            outcome = run_scenario(bank, level["levelId"], scenario, seed, n, r_range)
            wr = outcome["result"]["winRate"]
            rounds = outcome["result"]["averageRounds"]
            dr = outcome["result"]["drawRate"]
            if (
                wr_min <= wr <= wr_max
                and rounds_bounds[0] <= rounds <= rounds_bounds[1]
                and dr <= 0.05
            ):
                candidates.append({
                    "config": config,
                    "cost": compute_cost(task, config),
                    "wr": wr,
                    "rounds": rounds,
                })
        candidates.sort(key=lambda c: c["cost"])
        candidate_lists.append(candidates)

    best = None
    if all(len(lst) > 0 for lst in candidate_lists):
        for c1 in candidate_lists[0]:
            if best is not None and c1["cost"] >= best["cost"]:
                break
            for c2 in candidate_lists[1]:
                if best is not None and c1["cost"] + c2["cost"] >= best["cost"]:
                    break
                for c3 in candidate_lists[2]:
                    total = c1["cost"] + c2["cost"] + c3["cost"]
                    if best is not None and total >= best["cost"]:
                        break
                    if not (c1["wr"] > c2["wr"] > c3["wr"]):
                        continue
                    if budget is not None and total > budget:
                        continue
                    best = {"cost": total, "configs": (c1, c2, c3)}
                    break

    if best is None:
        raise RuntimeError("level-08: не найдено решение для 2 звёзд (перебор сочетаний)")
    combined = initial_config(task)
    for encounter, cand in zip(encounters, best["configs"]):
        combined[encounter["b"]] = dict(cand["config"][encounter["b"]])
    task.setdefault("references", {})["minCost"] = best["cost"]
    outcomes = simulate_task_outcomes(bank, level, task, combined, seed, n)
    final_ev = evaluate_task_py(task, combined, outcomes)
    cfg0 = initial_config(task)
    ev0 = evaluate_task_py(
        task,
        cfg0,
        simulate_task_outcomes(bank, level, task, cfg0, seed, n),
        ignore_reference_checks=True,
    )
    return {
        "candidateCounts": [len(lst) for lst in candidate_lists],
        "minCost": best["cost"],
        "budget": budget,
        "bestConfig": combined,
        "bestStars": final_ev["stars"],
        "bestMetrics": {
            k: (round(v, 6) if isinstance(v, float) else v) for k, v in final_ev["metrics"].items()
        },
        "initialStars": ev0["stars"],
        "initialOne": bool(ev0["blocking"] and ev0["tier_one"]),
    }


def calibrate_level_09(level: dict[str, Any], task: dict[str, Any], bank: RandomBank) -> dict[str, Any]:
    """Уровень 9: полный перебор конфигураций, эталон J — минимум целевой функции."""
    sim = level["simulation"]
    seed, n = sim["evaluationSeed"], sim["evaluationCount"]
    best = None
    best_two = None
    count = 0
    for config in iter_configs(task):
        count += 1
        outcomes = simulate_task_outcomes(bank, level, task, config, seed, n)
        ev = evaluate_task_py(task, config, outcomes, ignore_reference_checks=True)
        objective = ev["objective"]
        if best is None or objective < best["objective"]:
            best = {"objective": objective, "config": config}
        if ev["blocking"] and ev["tier_one"] and ev["tier_two"]:
            if best_two is None or objective < best_two["objective"]:
                best_two = {"objective": objective, "config": config}
    if best is None:
        raise RuntimeError("level-09: нет допустимых конфигураций")
    task.setdefault("references", {})["jReference"] = best["objective"]
    outcomes = simulate_task_outcomes(bank, level, task, best["config"], seed, n)
    final_ev = evaluate_task_py(task, best["config"], outcomes)
    cfg0 = initial_config(task)
    ev0 = evaluate_task_py(
        task,
        cfg0,
        simulate_task_outcomes(bank, level, task, cfg0, seed, n),
        ignore_reference_checks=True,
    )
    return {
        "configs": count,
        "jReference": best["objective"],
        "bestConfig": best["config"],
        "bestStars": final_ev["stars"],
        "bestMetrics": {
            k: (round(v, 6) if isinstance(v, float) else v) for k, v in final_ev["metrics"].items()
        },
        "objective": final_ev["objective"],
        "twoStarExists": best_two is not None,
        "initialObjective": ev0["objective"],
        "initialStars": ev0["stars"],
    }


# ---------------------------------------------------------------------------
# Поиск для уровней 6 и 10 (большие пространства)
# ---------------------------------------------------------------------------


def _config_from_values(
    base: dict[str, dict[str, float]],
    params: list[dict[str, Any]],
    values: list[float],
) -> dict[str, dict[str, float]]:
    config = {uid: dict(stats) for uid, stats in base.items()}
    for param, value in zip(params, values):
        config[param["unitId"]][param["stat"]] = value
    return config


def _role_penalty(config: dict[str, dict[str, float]]) -> float:
    penalty = 0.0
    if not (config["guardian"]["hp"] > config["duelist"]["hp"]):
        penalty += 0.5
    if not (config["guardian"]["defense"] > config["duelist"]["defense"]):
        penalty += 0.5
    if not (config["duelist"]["attack"] > config["guardian"]["attack"]):
        penalty += 0.5
    if not (config["arcanist"]["armorPenetration"] >= 0.25):
        penalty += 0.5
    return penalty


def _level6_penalty(metrics: dict[str, float], config: dict[str, dict[str, float]]) -> float:
    penalty = 0.0
    for cls in ("guardian", "duelist", "arcanist"):
        value = metrics[f"classWr.{cls}"]
        penalty += max(0.0, 0.45 - value) + max(0.0, value - 0.55)
    penalty += max(0.0, metrics["spread"] - 0.10)
    for pair in (
        "pairWr.guardian.duelist",
        "pairWr.duelist.guardian",
        "pairWr.guardian.arcanist",
        "pairWr.arcanist.guardian",
        "pairWr.duelist.arcanist",
        "pairWr.arcanist.duelist",
    ):
        value = metrics[pair]
        penalty += max(0.0, 0.40 - value) + max(0.0, value - 0.60)
    penalty += max(0.0, metrics["maxDr"] - 0.05)
    penalty += _role_penalty(config)
    return penalty


def _level10_penalty(metrics: dict[str, float], config: dict[str, dict[str, float]]) -> float:
    penalty = 0.0
    for cls in ("guardian", "duelist", "arcanist"):
        value = metrics[f"classWr.{cls}"]
        penalty += max(0.0, 0.45 - value) + max(0.0, value - 0.60)
    penalty += max(0.0, metrics["spread"] - 0.10)
    for cls in ("guardian", "duelist", "arcanist"):
        for enemy in ("bruiser", "striker"):
            value = metrics[f"pairWr.{cls}.{enemy}"]
            penalty += max(0.0, 0.25 - value) + max(0.0, value - 0.75)
    penalty += max(0.0, metrics["maxDr"] - 0.05)
    penalty += _role_penalty(config)
    return penalty


def search_matrix_configs(
    level: dict[str, Any],
    task: dict[str, Any],
    bank: RandomBank,
    penalty_fn,
    seed: int,
    screening_n: int,
    time_budget: float,
    rng_seed: int,
    keep_pool: int = 60,
) -> dict[str, Any]:
    """Стохастический локальный поиск конфигураций матрицы (уровни 6 и 10)."""
    rng = random.Random(rng_seed)
    params = task["editableParameters"]
    base = initial_config(task)
    value_lists = [allowed_values(param) for param in params]
    pool: dict[tuple[float, ...], dict[str, Any]] = {}
    best_any = None
    iterations = 0
    current = None
    start = time.time()
    while time.time() - start < time_budget:
        if current is None:
            values = [rng.choice(values_list) for values_list in value_lists]
        else:
            values = list(current["values"])
            mutations = 1 if rng.random() < 0.85 else 2
            for _ in range(mutations):
                index = rng.randrange(len(params))
                values[index] = rng.choice(value_lists[index])
        config = _config_from_values(base, params, values)
        outcomes = simulate_task_outcomes(bank, level, task, config, seed, screening_n)
        metrics = build_metrics(task, config, outcomes)
        penalty = penalty_fn(metrics, config)
        cost = compute_cost(task, config)
        iterations += 1
        candidate = {
            "values": values,
            "penalty": penalty,
            "cost": cost,
            "config": config,
            "metrics": metrics,
        }
        if penalty == 0.0:
            key = tuple(values)
            if key not in pool:
                pool[key] = candidate
                if len(pool) > keep_pool * 4:
                    ordered = sorted(pool.items(), key=lambda item: item[1]["cost"])[:keep_pool]
                    pool = dict(ordered)
        if (
            best_any is None
            or penalty < best_any["penalty"]
            or (penalty == best_any["penalty"] and cost < best_any["cost"])
        ):
            best_any = candidate
        if current is None:
            current = candidate
        else:
            better = (penalty, cost) < (current["penalty"], current["cost"])
            if better or rng.random() < 0.05:
                current = candidate
            if iterations % 200 == 0:
                current = None
    feasible = sorted(pool.values(), key=lambda item: item["cost"])
    return {"iterations": iterations, "bestAny": best_any, "feasible": feasible}


def calibrate_level_06(
    level: dict[str, Any], task: dict[str, Any], bank: RandomBank, time_budget: float = 30.0
) -> dict[str, Any]:
    sim = level["simulation"]
    seed, n = sim["evaluationSeed"], sim["evaluationCount"]
    search = search_matrix_configs(
        level, task, bank, _level6_penalty, seed, 300, time_budget, rng_seed=606
    )
    verified = None
    for candidate in search["feasible"][:20]:
        outcomes = simulate_task_outcomes(bank, level, task, candidate["config"], seed, n)
        ev = evaluate_task_py(task, candidate["config"], outcomes)
        if ev["stars"] >= 3:
            verified = {"config": candidate["config"], "stars": ev["stars"], "metrics": ev["metrics"]}
            break
    if verified is None:
        raise RuntimeError(
            f"level-06: 3★ не найдено; лучший штраф={search['bestAny']['penalty']:.4f}"
        )
    cfg0 = initial_config(task)
    ev0 = evaluate_task_py(
        task,
        cfg0,
        simulate_task_outcomes(bank, level, task, cfg0, seed, n),
        ignore_reference_checks=True,
    )
    return {
        "iterations": search["iterations"],
        "feasibleAtScreening": len(search["feasible"]),
        "bestConfig": verified["config"],
        "bestStars": verified["stars"],
        "bestMetrics": {
            k: (round(v, 6) if isinstance(v, float) else v) for k, v in verified["metrics"].items()
        },
        "initialStars": ev0["stars"],
    }


def _tighten_bounds(current: tuple[float, float], new: tuple[float, float]) -> tuple[float, float]:
    return (max(current[0], new[0]), min(current[1], new[1]))


def calibrate_level_10(
    level: dict[str, Any], task: dict[str, Any], bank: RandomBank
) -> dict[str, Any]:
    """Уровень 10: PvE-матрица. Классы не сражаются друг с другом, поэтому пространство
    распадается на три независимых перебора, после чего подбирается сочетание классов,
    удовлетворяющее Spread и ролевым ограничениям (минимум суммарной стоимости)."""
    sim = level["simulation"]
    seed, n = sim["evaluationSeed"], sim["evaluationCount"]
    r_range = (sim["rRange"][0], sim["rRange"][1])
    scenario = task["scenario"]
    classes = scenario["classes"]
    enemies = scenario["enemies"]
    units_by_id = {unit["id"]: unit for unit in task["units"]}

    class_wr_bounds = (0.0, 1.0)
    individual_bounds = (0.0, 1.0)
    individual_metrics: list[str] = []
    spread_limit = 1.0
    role_checks: list[dict[str, Any]] = []
    for check in all_checks(task):
        if check["type"] == "allInRange":
            if check["metrics"][0].startswith("classWr."):
                class_wr_bounds = _tighten_bounds(class_wr_bounds, (check["min"], check["max"]))
            elif check["metrics"][0].startswith("pairWr."):
                individual_bounds = _tighten_bounds(
                    individual_bounds, (check["min"], check["max"])
                )
                individual_metrics = check["metrics"]
        elif check["type"] == "atMost" and check["metric"] == "spread":
            spread_limit = min(spread_limit, check["value"])
        elif check["type"] in ("unitStatGreater", "unitStatAtLeast"):
            role_checks.append(check)

    def role_ok(config: dict[str, dict[str, float]]) -> bool:
        for check in role_checks:
            if check["type"] == "unitStatGreater":
                if not (
                    config[check["unitA"]][check["stat"]]
                    > config[check["unitB"]][check["stat"]]
                ):
                    return False
            elif not (config[check["unit"]][check["stat"]] >= check["value"]):
                return False
        return True

    options_by_class: dict[str, list[dict[str, Any]]] = {}
    for class_id in classes:
        params = [p for p in task["editableParameters"] if p["unitId"] == class_id]
        base = initial_config(task)
        class_metrics = [m for m in individual_metrics if m.startswith(f"pairWr.{class_id}.")]
        candidates = []
        for combo in product(*[allowed_values(p) for p in params]):
            config = {uid: dict(stats) for uid, stats in base.items()}
            for param, value in zip(params, combo):
                config[class_id][param["stat"]] = value
            wr_by_enemy: dict[str, float] = {}
            for enemy_id in enemies:
                sc = {
                    "scenarioId": f"pair:{class_id}:{enemy_id}",
                    "kind": "duel",
                    "a": {
                        "id": class_id,
                        "stats": config[class_id],
                        "passiveAbility": units_by_id[class_id].get("passiveAbility", "none"),
                    },
                    "b": {
                        "id": enemy_id,
                        "stats": config[enemy_id],
                        "passiveAbility": units_by_id[enemy_id].get("passiveAbility", "none"),
                    },
                }
                outcome = run_scenario(bank, level["levelId"], sc, seed, n, r_range)
                wr_by_enemy[enemy_id] = outcome["result"]["winRate"]
            class_wr = sum(wr_by_enemy.values()) / len(enemies)
            cost = 0
            for param in params:
                initial = units_by_id[class_id]["stats"][param["stat"]]
                cost += int(round(abs(config[class_id][param["stat"]] - initial) / param["step"]))
            ok = class_wr_bounds[0] <= class_wr <= class_wr_bounds[1]
            for metric in class_metrics:
                enemy_id = metric.rsplit(".", 1)[1]
                value = wr_by_enemy[enemy_id]
                if not (individual_bounds[0] <= value <= individual_bounds[1]):
                    ok = False
            if ok:
                candidates.append({
                    "config": config,
                    "stats": dict(config[class_id]),
                    "wr": wr_by_enemy,
                    "classWr": class_wr,
                    "cost": cost,
                })
        candidates.sort(key=lambda item: item["cost"])
        options_by_class[class_id] = candidates


    best = None
    guardian_opts = options_by_class.get("guardian", [])
    duelist_opts = options_by_class.get("duelist", [])
    arcanist_opts = options_by_class.get("arcanist", [])
    for g in guardian_opts:
        if best is not None and g["cost"] >= best["cost"]:
            break
        for d in duelist_opts:
            if best is not None and g["cost"] + d["cost"] >= best["cost"]:
                break
            if not (
                g["stats"]["hp"] > d["stats"]["hp"]
                and g["stats"]["defense"] > d["stats"]["defense"]
                and d["stats"]["attack"] > g["stats"]["attack"]
            ):
                continue
            for a in arcanist_opts:
                total = g["cost"] + d["cost"] + a["cost"]
                if best is not None and total >= best["cost"]:
                    break
                class_wrs = [g["classWr"], d["classWr"], a["classWr"]]
                if max(class_wrs) - min(class_wrs) > spread_limit:
                    continue
                merged = initial_config(task)
                merged["guardian"] = g["stats"]
                merged["duelist"] = d["stats"]
                merged["arcanist"] = a["stats"]
                if not role_ok(merged):
                    continue
                best = {"cost": total, "items": (g, d, a)}
                break

    if best is None:
        raise RuntimeError("level-10: не найдено сочетание классов для 3★")
    combined = initial_config(task)
    for class_id, item in zip(classes, best["items"]):
        combined[class_id] = dict(item["stats"])
    task.setdefault("references", {})["costReference"] = best["cost"]
    outcomes = simulate_task_outcomes(bank, level, task, combined, seed, n)
    final_ev = evaluate_task_py(task, combined, outcomes)
    cfg0 = initial_config(task)
    ev0 = evaluate_task_py(
        task,
        cfg0,
        simulate_task_outcomes(bank, level, task, cfg0, seed, n),
        ignore_reference_checks=True,
    )
    return {
        "candidateCounts": {class_id: len(opts) for class_id, opts in options_by_class.items()},
        "costReference": best["cost"],
        "bestConfig": combined,
        "bestStars": final_ev["stars"],
        "bestMetrics": {
            k: (round(v, 6) if isinstance(v, float) else v) for k, v in final_ev["metrics"].items()
        },
        "initialStars": ev0["stars"],
    }


# ---------------------------------------------------------------------------
# Golden-векторы
# ---------------------------------------------------------------------------


def generate_level_golden(level: dict[str, Any], bank: RandomBank) -> None:
    level_id = level["levelId"]
    sim = level["simulation"]
    seed = sim["evaluationSeed"]
    simulations = sim["evaluationCount"]
    tasks_out = []
    for task in level["tasks"]:
        config = initial_config(task)
        outcomes = simulate_task_outcomes(bank, level, task, config, seed, simulations)
        scenarios_out = []
        for scenario in resolve_scenarios(task, config):
            outcome = outcomes[scenario["scenarioId"]]
            scenarios_out.append({
                "scenarioId": scenario["scenarioId"],
                "kind": scenario["kind"],
                "result": outcome["result"],
                "averageHitsToDefeat": outcome["averageHitsToDefeat"],
            })
        tasks_out.append({
            "taskId": task["taskId"],
            "configuration": config,
            "scenarios": scenarios_out,
        })
    payload = {
        "levelId": level_id,
        "seed": seed,
        "simulations": simulations,
        "rRange": sim["rRange"],
        "tasks": tasks_out,
    }
    path = GOLDEN_DIR / f"{level_id}.json"
    path.write_text(json.dumps(payload, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"  golden: {path.name}")


def generate_passives_golden(bank: RandomBank) -> None:
    level_id = "passives"
    seed = 555001
    simulations = 500
    specs = [
        {
            "scenarioId": "combo-dummy",
            "kind": "dummy",
            "rRange": (0.9, 1.1),
            "a": {
                "id": "duelist",
                "stats": {"hp": 95, "attack": 21, "defense": 6, "speed": 13, "armorPenetration": 0},
                "passiveAbility": "combo",
            },
            "b": {
                "id": "dummy",
                "stats": {"hp": 120, "attack": 0, "defense": 8, "speed": 0, "armorPenetration": 0},
                "passiveAbility": "none",
            },
        },
        {
            "scenarioId": "fortify-turret",
            "kind": "turret",
            "rRange": (0.9, 1.1),
            "a": {
                "id": "turret",
                "stats": {"hp": 1, "attack": 18, "defense": 0, "speed": 0, "armorPenetration": 0},
                "passiveAbility": "none",
            },
            "b": {
                "id": "guardian",
                "stats": {"hp": 130, "attack": 16, "defense": 8, "speed": 8, "armorPenetration": 0},
                "passiveAbility": "fortify",
            },
        },
        {
            "scenarioId": "duelist-vs-guardian",
            "kind": "duel",
            "rRange": (0.9, 1.1),
            "a": {
                "id": "duelist",
                "stats": {"hp": 95, "attack": 22, "defense": 6, "speed": 13, "armorPenetration": 0},
                "passiveAbility": "combo",
            },
            "b": {
                "id": "guardian",
                "stats": {"hp": 130, "attack": 16, "defense": 8, "speed": 8, "armorPenetration": 0},
                "passiveAbility": "fortify",
            },
        },
        {
            "scenarioId": "wide-r-duel",
            "kind": "duel",
            "rRange": (0.75, 1.25),
            "a": {
                "id": "player",
                "stats": {"hp": 100, "attack": 16, "defense": 8, "speed": 10, "armorPenetration": 0},
                "passiveAbility": "none",
            },
            "b": {
                "id": "enemy",
                "stats": {"hp": 100, "attack": 17, "defense": 8, "speed": 8, "armorPenetration": 0},
                "passiveAbility": "none",
            },
        },
    ]
    scenarios_out = []
    for spec in specs:
        outcome = run_scenario(bank, level_id, spec, seed, simulations, spec["rRange"])
        scenarios_out.append({
            "scenarioId": spec["scenarioId"],
            "kind": spec["kind"],
            "rRange": list(spec["rRange"]),
            "a": spec["a"],
            "b": spec["b"],
            "result": outcome["result"],
            "averageHitsToDefeat": outcome["averageHitsToDefeat"],
        })
    payload = {
        "levelId": level_id,
        "seed": seed,
        "simulations": simulations,
        "scenarios": scenarios_out,
    }
    path = GOLDEN_DIR / "passives.json"
    path.write_text(json.dumps(payload, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"  golden: {path.name}")


# ---------------------------------------------------------------------------
# Драйвер калибровки
# ---------------------------------------------------------------------------


def calibrate_all(
    levels: list[dict[str, Any]],
    bank: RandomBank,
    selected: set[str] | None = None,
) -> dict[str, Any]:
    report: dict[str, Any] = {"levels": {}}
    for level in levels:
        level_id = level["levelId"]
        if selected is not None and level_id not in selected:
            continue
        entry: dict[str, Any] = {"tasks": {}}
        task = level["tasks"][0]
        if level_id == "level-06":
            entry["main"] = calibrate_level_06(level, task, bank)
            entry["stars"] = entry["main"]["bestStars"]
            entry["initialStars"] = entry["main"]["initialStars"]
        elif level_id == "level-07":
            entry["main"] = calibrate_level_07(level, task, bank)
            entry["warnings"] = entry["main"].get("warnings", [])
            entry["stars"] = entry["main"]["bestStars"]
            entry["initialStars"] = entry["main"]["initialStars"]
        elif level_id == "level-08":
            entry["main"] = calibrate_level_08(level, task, bank)
            entry["stars"] = entry["main"]["bestStars"]
            entry["initialStars"] = entry["main"]["initialStars"]
        elif level_id == "level-09":
            entry["main"] = calibrate_level_09(level, task, bank)
            entry["stars"] = entry["main"]["bestStars"]
            entry["initialStars"] = entry["main"]["initialStars"]
        elif level_id == "level-10":
            entry["main"] = calibrate_level_10(level, task, bank)
            entry["stars"] = entry["main"]["bestStars"]
            entry["initialStars"] = entry["main"]["initialStars"]
        else:
            for task_item in level["tasks"]:
                entry["tasks"][task_item["taskId"]] = calibrate_enumerated_task(
                    level, task_item, bank
                )
            entry["stars"] = min(t["bestStars"] for t in entry["tasks"].values())
            entry["initialStars"] = min(t["initialStars"] for t in entry["tasks"].values())
        report["levels"][level_id] = entry
        print(
            f"  {level_id}: bestStars={entry.get('stars')} initialStars={entry.get('initialStars')}"
        )
        for task_id, task_report in entry["tasks"].items():
            print(
                f"    {task_id}: сконфигурировано {task_report['configs']}, "
                f"1★={task_report['one']}, 2★={task_report['two']}, minCost={task_report['minCost']}"
            )
    return report


def write_levels(levels: list[dict[str, Any]], selected: set[str] | None = None) -> None:
    for level in levels:
        level_id = level["levelId"]
        if selected is not None and level_id not in selected:
            continue
        path = LEVELS_DIR / f"{level_id}.json"
        path.write_text(json.dumps(level, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def main() -> None:
    started = time.time()
    args = list(sys.argv[1:])
    selected: set[str] | None = None
    if "--only" in args:
        index = args.index("--only")
        selected = set(args[index + 1].split(","))
    no_write = "--no-write" in args
    levels_paths = sorted(LEVELS_DIR.glob("level-*.json"))
    levels = [json.loads(path.read_text(encoding="utf-8")) for path in levels_paths]
    if len(levels) != 10:
        raise SystemExit(f"Ожидалось 10 уровней, найдено {len(levels)}")

    bank = RandomBank()
    print("Калибровка эталонов...")
    report = calibrate_all(levels, bank, selected)
    if not no_write:
        write_levels(levels, selected)

    print("Генерация golden-векторов...")
    GOLDEN_DIR.mkdir(parents=True, exist_ok=True)
    for level in levels:
        if selected is not None and level["levelId"] not in selected:
            continue
        generate_level_golden(level, bank)
    if selected is None:
        generate_passives_golden(bank)

    report_path = GOLDEN_DIR / "calibration-report.json"
    if selected is None:
        previous = {}
        if report_path.exists():
            try:
                previous = json.loads(report_path.read_text(encoding="utf-8")).get("levels", {})
            except json.JSONDecodeError:
                previous = {}
        merged_levels = dict(previous)
        merged_levels.update(report["levels"])
        report = {"levels": dict(sorted(merged_levels.items()))}
    report_path.write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    warnings = [w for entry in report["levels"].values() for w in entry.get("warnings", [])]
    failures = []
    for level_id, entry in report["levels"].items():
        if entry.get("stars", 0) < 3:
            failures.append(f"{level_id}: не подтверждены 3★ (stars={entry.get('stars')})")
    print(f"Готово за {time.time() - started:.1f} с. Предупреждений: {len(warnings)}")
    for warning in warnings:
        print("  WARNING:", warning)
    if failures:
        print("НЕ ПОДТВЕРЖДЕНА ДОСТИЖИМОСТЬ:")
        for failure in failures:
            print("  FAIL:", failure)
        raise SystemExit(1)
    print("Все 10 уровней: достижимость 1/2/3★ подтверждена.")


if __name__ == "__main__":
    main()
