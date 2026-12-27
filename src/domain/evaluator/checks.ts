import type { TaskConfiguration } from "@/domain/simulation/scenarios";
import type { StatKey } from "@/domain/types/units";
import type { CheckDefinition, References } from "@/schemas/level.schema";

export interface CheckContext {
  metrics: Record<string, number>;
  config: TaskConfiguration;
  cost: number;
  patchSlots: number;
  references: References;
  objective?: number;
}

export interface CheckVisual {
  kind: "range" | "atLeast" | "atMost";
  unit: "fraction" | "points" | "value";
  value: number;
  min?: number;
  max?: number;
  /** Верхняя граница шкалы для отрисовки полосы. */
  scaleMax: number;
}

export interface CheckResult {
  label: string;
  passed: boolean;
  actual: string;
  target: string;
  /** v0.3: диагностическая подсказка из JSON уровня (без точных оптимальных значений). */
  hint?: string;
  /** Визуальные метаданные для полосы прогресса (не влияют на расчёт). */
  visual?: CheckVisual;
}

function isProbabilityMetric(metric: string): boolean {
  return (
    metric === "wr" ||
    metric === "lr" ||
    metric === "dr" ||
    metric.endsWith(".wr") ||
    metric.endsWith(".lr") ||
    metric.endsWith(".dr") ||
    metric.startsWith("classWr.") ||
    metric.startsWith("pairWr.")
  );
}

function metricVisualUnit(metric: string): CheckVisual["unit"] {
  if (isProbabilityMetric(metric)) {
    return "fraction";
  }
  if (metric === "spread") {
    return "points";
  }
  return "value";
}

function makeVisual(
  kind: CheckVisual["kind"],
  unit: CheckVisual["unit"],
  value: number,
  bounds: { min?: number; max?: number } = {},
): CheckVisual {
  const values = [Math.abs(value)];
  if (bounds.min !== undefined) {
    values.push(Math.abs(bounds.min));
  }
  if (bounds.max !== undefined) {
    values.push(Math.abs(bounds.max));
  }
  const peak = Math.max(...values);
  const scaleMax =
    unit === "fraction"
      ? 1
      : unit === "points"
        ? Math.max(0.2, peak * 1.4)
        : Math.max(1, peak * 1.25);
  return { kind, unit, value, ...bounds, scaleMax };
}

/** Метрики-доли отображаются в процентах, остальные — числом. */
export function formatMetric(metric: string, value: number): string {
  if (isProbabilityMetric(metric)) {
    return `${(value * 100).toFixed(1)}%`;
  }
  if (metric === "spread") {
    return `${(value * 100).toFixed(1)} п.п.`;
  }
  if (metric === "cost" || metric === "gaCompleted") {
    return `${value}`;
  }
  if (
    metric === "patchSlots" ||
    metric === "manualValidated" ||
    metric === "gaValidated" ||
    metric === "solutionSelected" ||
    metric.endsWith(".totalSimulations")
  ) {
    return `${value}`;
  }
  return Number.isInteger(value) ? `${value}` : value.toFixed(2);
}

export function formatStatValue(stat: StatKey, value: number): string {
  if (stat === "armorPenetration") {
    return value.toFixed(2);
  }
  return `${value}`;
}

function formatList(values: number[]): string {
  return values.map((value) => value.toFixed(2)).join(", ");
}

function makeResult(
  label: string,
  passed: boolean,
  actual: string,
  target: string,
  hint?: string,
  visual?: CheckVisual,
): CheckResult {
  const base: CheckResult =
    hint === undefined
      ? { label, passed, actual, target }
      : { label, passed, actual, target, hint };
  return visual === undefined ? base : { ...base, visual };
}

/**
 * Проверяет одно условие звёзд/ограничение (декларативно из JSON уровня).
 * Все проверки чистые: метрики, конфигурация, стоимость и эталоны.
 */
export function evaluateCheck(check: CheckDefinition, ctx: CheckContext): CheckResult {
  const metric = (name: string): number => {
    const value = ctx.metrics[name];
    if (value === undefined) {
      throw new Error(`Метрика "${name}" недоступна для проверки "${check.label}"`);
    }
    return value;
  };
  const result = (
    label: string,
    passed: boolean,
    actual: string,
    target: string,
    visual?: CheckVisual,
  ): CheckResult => makeResult(label, passed, actual, target, check.diagnosticHint, visual);

  switch (check.type) {
    case "range": {
      const actual = metric(check.metric);
      return result(
        check.label,
        actual >= check.min && actual <= check.max,
        formatMetric(check.metric, actual),
        `${formatMetric(check.metric, check.min)} – ${formatMetric(check.metric, check.max)}`,
        makeVisual("range", metricVisualUnit(check.metric), actual, {
          min: check.min,
          max: check.max,
        }),
      );
    }
    case "atLeast": {
      const actual = metric(check.metric);
      return result(
        check.label,
        actual >= check.value,
        formatMetric(check.metric, actual),
        `не менее ${formatMetric(check.metric, check.value)}`,
        makeVisual("atLeast", metricVisualUnit(check.metric), actual, { min: check.value }),
      );
    }
    case "atMost": {
      const actual = metric(check.metric);
      return result(
        check.label,
        actual <= check.value,
        formatMetric(check.metric, actual),
        `не более ${formatMetric(check.metric, check.value)}`,
        makeVisual("atMost", metricVisualUnit(check.metric), actual, { max: check.value }),
      );
    }
    case "equals": {
      const actual = metric(check.metric);
      return result(
        check.label,
        Math.abs(actual - check.value) < 1e-9,
        `${actual}`,
        `${check.value}`,
        makeVisual("range", "value", actual, { min: check.value, max: check.value }),
      );
    }
    case "allInRange": {
      const values = check.metrics.map(metric);
      const passed = values.every((value) => value >= check.min && value <= check.max);
      const firstName = check.metrics[0];
      return result(
        check.label,
        passed,
        formatList(values),
        `${formatMetric(firstName, check.min)} – ${formatMetric(firstName, check.max)} для каждого`,
      );
    }
    case "maxDifference": {
      const values = check.metrics.map(metric);
      const actual = Math.max(...values) - Math.min(...values);
      return result(
        check.label,
        actual <= check.value,
        `${(actual * 100).toFixed(1)} п.п.`,
        `не более ${(check.value * 100).toFixed(1)} п.п.`,
        makeVisual("atMost", "points", actual, { max: check.value }),
      );
    }
    case "strictlyDescending": {
      const values = check.metrics.map(metric);
      let passed = true;
      for (let index = 0; index + 1 < values.length; index += 1) {
        if (!(values[index] > values[index + 1])) {
          passed = false;
        }
      }
      return result(
        check.label,
        passed,
        values
          .map((value, index) => `${check.metrics[index]}=${(value * 100).toFixed(1)}%`)
          .join(", "),
        "строго убывающая последовательность Win Rate",
      );
    }
    case "unitStatGreater": {
      const valueA = ctx.config[check.unitA]?.[check.stat];
      const valueB = ctx.config[check.unitB]?.[check.stat];
      if (valueA === undefined || valueB === undefined) {
        throw new Error(`Проверка "${check.label}": нет статистики юнитов`);
      }
      return result(
        check.label,
        valueA > valueB,
        `${formatStatValue(check.stat, valueA)} против ${formatStatValue(check.stat, valueB)}`,
        `${check.unitA}.${check.stat} > ${check.unitB}.${check.stat}`,
        makeVisual("atLeast", "value", valueA, { min: valueB }),
      );
    }
    case "unitStatAtLeast": {
      const value = ctx.config[check.unit]?.[check.stat];
      if (value === undefined) {
        throw new Error(`Проверка "${check.label}": нет статистики юнита ${check.unit}`);
      }
      return result(
        check.label,
        value >= check.value,
        formatStatValue(check.stat, value),
        `не менее ${formatStatValue(check.stat, check.value)}`,
        makeVisual("atLeast", "value", value, { min: check.value }),
      );
    }
    case "costAtMost":
      return result(
        check.label,
        ctx.cost <= check.value,
        `${ctx.cost}`,
        `не более ${check.value}`,
        makeVisual("atMost", "value", ctx.cost, { max: check.value }),
      );
    case "patchSlotsAtMost":
      return result(
        check.label,
        ctx.patchSlots <= check.value,
        `${ctx.patchSlots}`,
        `не более ${check.value}`,
        makeVisual("atMost", "value", ctx.patchSlots, { max: check.value }),
      );
    case "costWithinReference": {
      const reference = ctx.references[check.key];
      if (reference === undefined) {
        return result(check.label, false, `${ctx.cost}`, "эталон не задан");
      }
      return result(
        check.label,
        ctx.cost <= reference,
        `${ctx.cost}`,
        `не более ${reference}`,
        makeVisual("atMost", "value", ctx.cost, { max: reference }),
      );
    }
    case "objectiveWithinReference": {
      const reference = ctx.references.jReference;
      if (reference === undefined || ctx.objective === undefined) {
        return result(
          check.label,
          false,
          ctx.objective === undefined ? "—" : ctx.objective.toFixed(4),
          "эталон не задан",
        );
      }
      const limit = reference + check.epsilon;
      return result(
        check.label,
        ctx.objective <= limit,
        ctx.objective.toFixed(4),
        `не более ${limit.toFixed(4)}`,
        makeVisual("atMost", "value", ctx.objective, { max: limit }),
      );
    }
  }
}
