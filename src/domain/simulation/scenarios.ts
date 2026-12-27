import { effectiveTaskConfiguration } from "@/domain/evaluator/configuration";
import type { CombatUnit, ScenarioKind } from "@/domain/types/simulation";
import type { StatKey, UnitStats } from "@/domain/types/units";
import type { TaskDefinition } from "@/schemas/level.schema";

/** Текущие характеристики юнитов одной задачи: unitId -> stats. */
export type TaskConfiguration = Record<string, UnitStats>;

/** Один развёрнутый сценарий, готовый к подаче в боевое ядро. */
export interface ResolvedScenario {
  scenarioId: string;
  kind: ScenarioKind;
  /** duel: атакующий/игрок; dummy: атакующий; turret: турель. */
  a: CombatUnit;
  /** duel: противник; dummy: dummy; turret: цель. */
  b: CombatUnit;
}

function resolveUnit(task: TaskDefinition, config: TaskConfiguration, unitId: string): CombatUnit {
  const unit = task.units.find((item) => item.id === unitId);
  if (!unit) {
    throw new Error(`Юнит "${unitId}" не найден в задаче "${task.taskId}"`);
  }
  const stats = config[unitId] ?? unit.stats;
  return { id: unit.id, stats, passiveAbility: unit.passiveAbility };
}

/**
 * Разворачивает декларативный scenario из JSON уровня в конкретные сценарии.
 * Матрицы PvP/PvE, группы и последовательности столкновений превращаются в набор сценариев.
 */
export function resolveTaskScenarios(
  task: TaskDefinition,
  config: TaskConfiguration,
): ResolvedScenario[] {
  const scenario = task.scenario;
  const effective = effectiveTaskConfiguration(task, config);
  switch (scenario.kind) {
    case "duel":
      return [
        {
          scenarioId: "main",
          kind: "duel",
          a: resolveUnit(task, effective, scenario.a),
          b: resolveUnit(task, effective, scenario.b),
        },
      ];
    case "dummy":
      return [
        {
          scenarioId: "main",
          kind: "dummy",
          a: resolveUnit(task, effective, scenario.attacker),
          b: resolveUnit(task, effective, scenario.dummy),
        },
      ];
    case "turret":
      return [
        {
          scenarioId: "main",
          kind: "turret",
          a: resolveUnit(task, effective, scenario.turret),
          b: resolveUnit(task, effective, scenario.target),
        },
      ];
    case "duel-sequence":
      return scenario.encounters.map((encounter) => ({
        scenarioId: encounter.id,
        kind: "duel" as const,
        a: resolveUnit(task, effective, encounter.a),
        b: resolveUnit(task, effective, encounter.b),
      }));
    case "pvp-matrix":
      return scenario.pairings.map(([idA, idB]) => ({
        scenarioId: `pair:${idA}:${idB}`,
        kind: "duel" as const,
        a: resolveUnit(task, effective, idA),
        b: resolveUnit(task, effective, idB),
      }));
    case "pve-matrix": {
      const list: ResolvedScenario[] = [];
      for (const classId of scenario.classes) {
        for (const enemyId of scenario.enemies) {
          list.push({
            scenarioId: `pair:${classId}:${enemyId}`,
            kind: "duel",
            a: resolveUnit(task, effective, classId),
            b: resolveUnit(task, effective, enemyId),
          });
        }
      }
      return list;
    }
    case "scenario-group":
      return scenario.scenarios.map((child) =>
        child.kind === "duel"
          ? {
              scenarioId: child.id,
              kind: "duel" as const,
              a: resolveUnit(task, effective, child.a ?? ""),
              b: resolveUnit(task, effective, child.b ?? ""),
            }
          : {
              scenarioId: child.id,
              kind: "dummy" as const,
              a: resolveUnit(task, effective, child.attacker ?? ""),
              b: resolveUnit(task, effective, child.dummy ?? ""),
            },
      );
  }
}

/** Все редактируемые статистики задачи (для UI и валидации). */
export function editableParameterKeys(
  task: TaskDefinition,
): Array<{ unitId: string; stat: StatKey }> {
  return task.editableParameters.map((param) => ({ unitId: param.unitId, stat: param.stat }));
}
