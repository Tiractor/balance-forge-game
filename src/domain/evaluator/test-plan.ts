import type { TestPlanDefinition } from "@/schemas/level.schema";

/** v0.3: распределение QA Credits по сценариям уровня 7 (только дополнительные симуляции). */
export type TestAllocation = Record<string, number>;

export function defaultAllocation(plan: TestPlanDefinition): TestAllocation {
  const allocation: TestAllocation = {};
  for (const scenario of plan.scenarios) {
    allocation[scenario.id] = plan.minAdditional;
  }
  return allocation;
}

/** Приводит сохранённое распределение к допустимому виду (неизвестные id и мусор отбрасываются). */
export function normalizeAllocation(
  plan: TestPlanDefinition,
  raw: TestAllocation | null | undefined,
): TestAllocation {
  const fallback = defaultAllocation(plan);
  if (!raw) {
    return fallback;
  }
  const allocation: TestAllocation = {};
  for (const scenario of plan.scenarios) {
    const candidate = raw[scenario.id];
    const valid =
      typeof candidate === "number" &&
      Number.isInteger(candidate) &&
      candidate >= plan.minAdditional &&
      candidate % plan.allocationStep === 0;
    allocation[scenario.id] = valid ? candidate : fallback[scenario.id];
  }
  return allocation;
}

export function spentCredits(plan: TestPlanDefinition, allocation: TestAllocation): number {
  let total = 0;
  for (const scenario of plan.scenarios) {
    total += allocation[scenario.id] ?? 0;
  }
  return total;
}

export function remainingCredits(plan: TestPlanDefinition, allocation: TestAllocation): number {
  return plan.budget - spentCredits(plan, allocation);
}

export function totalSimulationsFor(
  plan: TestPlanDefinition,
  allocation: TestAllocation,
  scenarioId: string,
): number {
  return plan.pilotN + (allocation[scenarioId] ?? 0);
}

/** Возвращает список ошибок распределения (пустой — допустимо). */
export function validateAllocation(plan: TestPlanDefinition, allocation: TestAllocation): string[] {
  const errors: string[] = [];
  for (const scenario of plan.scenarios) {
    const value = allocation[scenario.id];
    if (value === undefined) {
      errors.push(`Не задано распределение для сценария «${scenario.label}»`);
      continue;
    }
    if (!Number.isInteger(value) || value % plan.allocationStep !== 0) {
      errors.push(
        `Сценарий «${scenario.label}»: распределение должно быть кратно ${plan.allocationStep}`,
      );
    }
    if (value < plan.minAdditional) {
      errors.push(
        `Сценарий «${scenario.label}»: минимум ${plan.minAdditional} дополнительных симуляций`,
      );
    }
    if (plan.pilotN + value < plan.minTotalSample) {
      errors.push(
        `Сценарий «${scenario.label}»: итоговая выборка должна быть не меньше ${plan.minTotalSample}`,
      );
    }
  }
  for (const id of Object.keys(allocation)) {
    if (!plan.scenarios.some((scenario) => scenario.id === id)) {
      errors.push(`Неизвестный сценарий распределения «${id}»`);
    }
  }
  if (spentCredits(plan, allocation) > plan.budget) {
    errors.push(`Бюджет QA Credits превышен: ${spentCredits(plan, allocation)} > ${plan.budget}`);
  }
  return errors;
}

/** Изменяет распределение на шаг allocationStep с учётом минимума и бюджета. */
export function adjustAllocation(
  plan: TestPlanDefinition,
  allocation: TestAllocation,
  scenarioId: string,
  direction: 1 | -1,
): TestAllocation {
  const next = normalizeAllocation(plan, allocation);
  const current = next[scenarioId];
  if (current === undefined) {
    return next;
  }
  const candidate = current + direction * plan.allocationStep;
  if (candidate < plan.minAdditional) {
    return next;
  }
  if (direction > 0 && spentCredits(plan, next) + plan.allocationStep > plan.budget) {
    return next;
  }
  next[scenarioId] = candidate;
  return next;
}

/** Сбрасывает распределение к минимальному (все сценарии получают minAdditional). */
export function resetAllocation(plan: TestPlanDefinition): TestAllocation {
  return defaultAllocation(plan);
}
