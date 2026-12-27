import type { TaskConfiguration } from "@/domain/simulation/scenarios";
import { STAT_KEYS, type StatKey, type UnitStats, cloneStats } from "@/domain/types/units";
import type { LevelDefinition, TaskDefinition } from "@/schemas/level.schema";

export type LevelConfiguration = Record<string, TaskConfiguration>;

export interface ParameterChange {
  unitId: string;
  unitName: string;
  stat: StatKey;
  initial: number;
  current: number;
  delta: number;
}

const STEP_EPS = 1e-6;

export function normalizeStatValue(value: number): number {
  return Math.round(value * 1e9) / 1e9;
}

/**
 * v0.3: производные характеристики (derivedDefense, LDD v0.3.4).
 * DEF юнита = clamp(DEF(unitId) + offset, 0, 60). Мутирует переданную конфигурацию.
 */
export function applyDerivedStats(
  task: TaskDefinition,
  config: TaskConfiguration,
): TaskConfiguration {
  for (const unit of task.units) {
    if (!unit.derivedDefense) {
      continue;
    }
    const source = config[unit.derivedDefense.unitId];
    const own = config[unit.id];
    if (!source || !own) {
      continue;
    }
    own.defense = Math.min(60, Math.max(0, source.defense + unit.derivedDefense.offset));
  }
  return config;
}

/** Копия конфигурации задачи с актуальными производными характеристиками. */
export function effectiveTaskConfiguration(
  task: TaskDefinition,
  config: TaskConfiguration,
): TaskConfiguration {
  return applyDerivedStats(task, cloneTaskConfiguration(config));
}

export function createTaskConfiguration(task: TaskDefinition): TaskConfiguration {
  const config: TaskConfiguration = {};
  for (const unit of task.units) {
    config[unit.id] = cloneStats(unit.stats);
  }
  return applyDerivedStats(task, config);
}

export function createInitialConfiguration(level: LevelDefinition): LevelConfiguration {
  const configuration: LevelConfiguration = {};
  for (const task of level.tasks) {
    configuration[task.taskId] = createTaskConfiguration(task);
  }
  return configuration;
}

export function cloneTaskConfiguration(config: TaskConfiguration): TaskConfiguration {
  const clone: TaskConfiguration = {};
  for (const [unitId, stats] of Object.entries(config)) {
    clone[unitId] = cloneStats(stats);
  }
  return clone;
}

export function cloneLevelConfiguration(config: LevelConfiguration): LevelConfiguration {
  const clone: LevelConfiguration = {};
  for (const [taskId, taskConfig] of Object.entries(config)) {
    clone[taskId] = cloneTaskConfiguration(taskConfig);
  }
  return clone;
}

/** Допустимые значения параметра: min, min+step, ..., max. */
export function allowedValues(min: number, max: number, step: number): number[] {
  const steps = Math.round((max - min) / step);
  const values: number[] = [];
  for (let index = 0; index <= steps; index += 1) {
    values.push(normalizeStatValue(min + index * step));
  }
  return values;
}

export function isStepAligned(value: number, step: number): boolean {
  const ratio = value / step;
  return Math.abs(ratio - Math.round(ratio)) < STEP_EPS;
}

/**
 * Проверяет конфигурацию задачи: диапазоны, шаг и неизменяемость заблокированных статов.
 * Возвращает список ошибок (пустой — конфигурация допустима).
 */
export function validateTaskConfiguration(
  task: TaskDefinition,
  config: TaskConfiguration,
): string[] {
  const errors: string[] = [];
  const effective = effectiveTaskConfiguration(task, config);
  for (const unit of task.units) {
    const stats = effective[unit.id];
    if (!stats) {
      errors.push(`Нет конфигурации для юнита «${unit.name}»`);
      continue;
    }
    for (const stat of STAT_KEYS) {
      if (unit.derivedDefense && stat === "defense") {
        // Производная характеристика проверяется через исходный параметр.
        continue;
      }
      const param = task.editableParameters.find(
        (item) => item.unitId === unit.id && item.stat === stat,
      );
      const value = stats[stat];
      if (param) {
        if (value < param.min - STEP_EPS || value > param.max + STEP_EPS) {
          errors.push(`${unit.name}: ${stat} = ${value} вне диапазона ${param.min}–${param.max}`);
        }
        if (!isStepAligned(value - param.min, param.step)) {
          errors.push(`${unit.name}: ${stat} = ${value} не кратен шагу ${param.step}`);
        }
      } else if (Math.abs(value - unit.stats[stat]) > STEP_EPS) {
        errors.push(`${unit.name}: параметр ${stat} заблокирован`);
      }
    }
  }
  return errors;
}

/**
 * v0.3: Patch Slots — число редактируемых параметров, итоговое значение которых
 * отличается от исходного (возврат к исходному значению освобождает слот).
 */
export function countModifiedSlots(task: TaskDefinition, config: TaskConfiguration): number {
  let slots = 0;
  for (const param of task.editableParameters) {
    const unit = task.units.find((item) => item.id === param.unitId);
    if (!unit) {
      continue;
    }
    const initial = unit.stats[param.stat];
    const current = config[param.unitId]?.[param.stat] ?? initial;
    if (Math.abs(current - initial) > STEP_EPS) {
      slots += 1;
    }
  }
  return slots;
}

/** v0.3: Patch Slots по всем задачам уровня (scope = level). */
export function countLevelModifiedSlots(
  level: LevelDefinition,
  configuration: LevelConfiguration,
): number {
  let slots = 0;
  for (const task of level.tasks) {
    const taskConfig = configuration[task.taskId];
    if (taskConfig) {
      slots += countModifiedSlots(task, taskConfig);
    }
  }
  return slots;
}

/**
 * Modification Cost (LDD v0.2 §1.6): C = Σ |θ_i − θ_0i| / s_i по редактируемым параметрам.
 * Значения выровнены по шагу, поэтому деление округляется до целого.
 */
export function computeTaskCost(task: TaskDefinition, config: TaskConfiguration): number {
  let cost = 0;
  for (const param of task.editableParameters) {
    const unit = task.units.find((item) => item.id === param.unitId);
    if (!unit) {
      continue;
    }
    const initial = unit.stats[param.stat];
    const current = config[param.unitId]?.[param.stat] ?? initial;
    cost += Math.round(Math.abs(current - initial) / param.step);
  }
  return cost;
}

export function describeParameterChanges(
  task: TaskDefinition,
  config: TaskConfiguration,
): ParameterChange[] {
  const changes: ParameterChange[] = [];
  for (const param of task.editableParameters) {
    const unit = task.units.find((item) => item.id === param.unitId);
    if (!unit) {
      continue;
    }
    const initial = unit.stats[param.stat];
    const current = config[param.unitId]?.[param.stat] ?? initial;
    changes.push({
      unitId: unit.id,
      unitName: unit.name,
      stat: param.stat,
      initial,
      current,
      delta: normalizeStatValue(current - initial),
    });
  }
  return changes;
}

export function unitStatsOf(config: TaskConfiguration, unitId: string): UnitStats {
  const stats = config[unitId];
  if (!stats) {
    throw new Error(`Нет статистики для юнита "${unitId}"`);
  }
  return stats;
}
