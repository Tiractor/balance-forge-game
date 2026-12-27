import type { TaskEvaluation } from "@/domain/evaluator/evaluator";
import type { ScenarioOutcome } from "@/domain/simulation/engine";
import type { SimulationResult } from "@/domain/types/simulation";
import type { TaskDefinition } from "@/schemas/level.schema";
import type { RunSnapshot } from "../state/workspaceHelpers";

export interface MetricCard {
  label: string;
  value: string;
}

export interface ChartData {
  title: string;
  data: Array<{ name: string; value: number }>;
}

function pct(value: number | undefined): string {
  return value === undefined ? "—" : `${(value * 100).toFixed(1)}%`;
}

function num(value: number | undefined, digits = 2): string {
  return value === undefined ? "—" : value.toFixed(digits);
}

function classIdsFromMetrics(metrics: Record<string, number>): string[] {
  const ids: string[] = [];
  for (const key of Object.keys(metrics)) {
    if (key.startsWith("classWr.")) {
      ids.push(key.slice("classWr.".length));
    }
  }
  return ids;
}

export function getScenarioOutcome(
  snapshot: RunSnapshot | null,
  taskId: string,
  scenarioId: string,
): ScenarioOutcome | undefined {
  return snapshot?.results[taskId]?.[scenarioId];
}

export function buildMetricCards(task: TaskDefinition, evaluation: TaskEvaluation): MetricCard[] {
  const metrics = evaluation.metrics;
  const cards: MetricCard[] = [];
  const kind = task.scenario.kind;

  if (kind === "duel" || kind === "dummy" || kind === "turret") {
    if (kind === "duel") {
      cards.push({ label: "Win Rate", value: pct(metrics.wr) });
      cards.push({ label: "Draw Rate", value: pct(metrics.dr) });
      cards.push({ label: "Средняя длительность, раунды", value: num(metrics.averageRounds) });
    }
    cards.push({
      label: kind === "turret" ? "HitsToDefeat (среднее)" : "TTK (среднее)",
      value: num(kind === "turret" ? metrics.averageHitsToDefeat : metrics.averageTtk),
    });
    cards.push({ label: "Средний урон за атаку", value: num(metrics.averageDamage) });
    if (kind === "duel") {
      cards.push({
        label: "Ширина 95% CI",
        value: metrics.ciWidth === undefined ? "—" : `${(metrics.ciWidth * 100).toFixed(1)} п.п.`,
      });
    }
  } else if (kind === "duel-sequence") {
    for (const encounter of task.scenario.encounters) {
      cards.push({ label: `${encounter.id}: WR`, value: pct(metrics[`${encounter.id}.wr`]) });
      cards.push({
        label: `${encounter.id}: раунды`,
        value: num(metrics[`${encounter.id}.averageRounds`]),
      });
    }
    cards.push({ label: "Max Draw Rate", value: pct(metrics.maxDr) });
  } else if (kind === "scenario-group") {
    for (const child of task.scenario.scenarios) {
      if (child.kind === "duel") {
        cards.push({ label: `${child.id}: WR`, value: pct(metrics[`${child.id}.wr`]) });
        cards.push({
          label: `${child.id}: ширина CI`,
          value:
            metrics[`${child.id}.ciWidth`] === undefined
              ? "—"
              : `${(metrics[`${child.id}.ciWidth`] * 100).toFixed(1)} п.п.`,
        });
        cards.push({
          label: `${child.id}: выборка`,
          value: num(metrics[`${child.id}.totalSimulations`], 0),
        });
      } else {
        cards.push({
          label: `${child.id}: урон`,
          value: num(metrics[`${child.id}.averageDamage`]),
        });
        cards.push({ label: `${child.id}: TTK`, value: num(metrics[`${child.id}.averageTtk`]) });
      }
    }
    cards.push({ label: "Max Draw Rate", value: pct(metrics.maxDr) });
  } else {
    for (const classId of classIdsFromMetrics(metrics)) {
      cards.push({ label: `ClassWR ${classId}`, value: pct(metrics[`classWr.${classId}`]) });
    }
    cards.push({
      label: "Spread",
      value: metrics.spread === undefined ? "—" : `${(metrics.spread * 100).toFixed(1)} п.п.`,
    });
    cards.push({ label: "Max Draw Rate", value: pct(metrics.maxDr) });
  }

  cards.push({ label: "Стоимость изменений C", value: `${evaluation.cost}` });
  if (metrics.patchSlots !== undefined && metrics.patchSlots > 0) {
    cards.push({ label: "Использовано Patch Slots", value: `${metrics.patchSlots}` });
  }
  if (evaluation.objective !== undefined) {
    cards.push({ label: "Целевая функция J", value: evaluation.objective.toFixed(4) });
  }
  return cards;
}

export function buildChartData(task: TaskDefinition, evaluation: TaskEvaluation): ChartData | null {
  const metrics = evaluation.metrics;
  const kind = task.scenario.kind;

  if (kind === "duel") {
    return {
      title: "Win Rate игрока, %",
      data: [{ name: "Win Rate", value: Number(((metrics.wr ?? 0) * 100).toFixed(1)) }],
    };
  }
  if (kind === "dummy" || kind === "turret") {
    return {
      title: kind === "turret" ? "HitsToDefeat" : "TTK (атак)",
      data: [
        {
          name: kind === "turret" ? "HitsToDefeat" : "TTK",
          value: Number((metrics.averageTtk ?? 0).toFixed(2)),
        },
      ],
    };
  }
  if (kind === "duel-sequence") {
    return {
      title: "Кривая сложности (Win Rate, %)",
      data: task.scenario.encounters.map((encounter) => ({
        name: encounter.id.replace("encounter-", "Столкновение "),
        value: Number(((metrics[`${encounter.id}.wr`] ?? 0) * 100).toFixed(1)),
      })),
    };
  }
  if (kind === "scenario-group") {
    return {
      title: "Показатели сценариев",
      data: task.scenario.scenarios.map((child) => ({
        name: child.id,
        value:
          child.kind === "duel"
            ? Number(((metrics[`${child.id}.wr`] ?? 0) * 100).toFixed(1))
            : Number((metrics[`${child.id}.averageDamage`] ?? 0).toFixed(2)),
      })),
    };
  }
  return {
    title: "Средний Win Rate классов, %",
    data: classIdsFromMetrics(metrics).map((classId) => ({
      name: classId,
      value: Number(((metrics[`classWr.${classId}`] ?? 0) * 100).toFixed(1)),
    })),
  };
}

export function buildTtkCards(result: SimulationResult | undefined): MetricCard[] {
  if (!result) {
    return [];
  }
  return [
    { label: "TTK: минимум", value: `${result.ttkMin}` },
    { label: "TTK: максимум", value: `${result.ttkMax}` },
    { label: "TTK: среднее", value: result.ttkMean.toFixed(2) },
    { label: "TTK: стандартное отклонение", value: result.ttkStdDev.toFixed(2) },
  ];
}

export function buildHistogramData(result: SimulationResult | undefined): ChartData | null {
  if (!result || result.ttkHistogram.length === 0) {
    return null;
  }
  return {
    title: "Распределение TTK (число атак → частота)",
    data: result.ttkHistogram.map((bin) => ({
      name: `${bin.attacks}`,
      value: bin.count,
    })),
  };
}
