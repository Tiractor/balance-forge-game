import type { ExperimentComparison } from "@/domain/evaluator/comparison";
import {
  type AnalyticsEvent,
  type ExperimentRecord,
  type LevelProgress,
  type PlayerProgress,
  type ProgressExport,
  progressExportSchema,
  progressExportSchemaV1,
} from "@/schemas/progress.schema";

export function buildProgressExport(
  player: PlayerProgress,
  levels: Record<string, LevelProgress>,
): ProgressExport {
  return {
    version: 2,
    exportedAt: Date.now(),
    player,
    levels: Object.values(levels),
  };
}

export function progressExportToJson(
  player: PlayerProgress,
  levels: Record<string, LevelProgress>,
): string {
  return JSON.stringify(buildProgressExport(player, levels), null, 2);
}

/** Импорт прогресса: v2 или миграция v1 → v2 (LDD v0.3.12). */
export function parseProgressImport(jsonText: string): {
  player: PlayerProgress;
  levels: LevelProgress[];
} {
  let raw: unknown;
  try {
    raw = JSON.parse(jsonText);
  } catch {
    throw new Error("Импорт прогресса: файл не является корректным JSON");
  }
  const parsedV2 = progressExportSchema.safeParse(raw);
  if (parsedV2.success) {
    return { player: parsedV2.data.player, levels: parsedV2.data.levels };
  }
  const parsedV1 = progressExportSchemaV1.safeParse(raw);
  if (parsedV1.success) {
    return { player: parsedV1.data.player, levels: parsedV1.data.levels };
  }
  const details = parsedV2.error.issues
    .map((issue) => `${issue.path.join(".")}: ${issue.message}`)
    .join("; ");
  throw new Error(`Импорт прогресса: ${details}`);
}

export function experimentsToJson(experiments: readonly ExperimentRecord[]): string {
  return JSON.stringify(experiments, null, 2);
}

function csvEscape(value: string): string {
  if (/[",\n\r]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

/** Таблица статистики экспериментов в CSV (GDD §11.3). */
export function experimentsToCsv(experiments: readonly ExperimentRecord[]): string {
  const baseColumns = [
    "experimentId",
    "levelId",
    "taskId",
    "mode",
    "cost",
    "stars",
    "objectiveValue",
    "seed",
    "timestamp",
  ];
  const metricKeys = new Set<string>();
  for (const record of experiments) {
    for (const key of Object.keys(record.metrics)) {
      metricKeys.add(key);
    }
  }
  const metricColumns = [...metricKeys].sort();
  const header = [...baseColumns, ...metricColumns].join(",");
  const rows = experiments.map((record) => {
    const base = [
      record.experimentId,
      record.levelId,
      record.taskId,
      record.mode,
      String(record.cost),
      record.stars === undefined ? "" : String(record.stars),
      record.objectiveValue === undefined ? "" : String(record.objectiveValue),
      String(record.seed),
      String(record.timestamp),
    ];
    const metricValues = metricColumns.map((key) => {
      const value = record.metrics[key];
      return value === undefined ? "" : String(value);
    });
    return [...base, ...metricValues].map(csvEscape).join(",");
  });
  return [header, ...rows].join("\n");
}

/** v0.3: экспорт локальной аналитики (не входит в экспорт прогресса). */
export function analyticsToJson(events: readonly AnalyticsEvent[]): string {
  return JSON.stringify(events, null, 2);
}

export function analyticsToCsv(events: readonly AnalyticsEvent[]): string {
  const header = ["eventId", "name", "levelId", "timestamp", "payload"].join(",");
  const rows = events.map((event) =>
    [
      event.eventId,
      event.name,
      event.levelId ?? "",
      String(event.timestamp),
      JSON.stringify(event.payload),
    ]
      .map(csvEscape)
      .join(","),
  );
  return [header, ...rows].join("\n");
}

/** v0.3: экспорт сравнения двух экспериментов. */
export function comparisonToJson(comparison: ExperimentComparison): string {
  return JSON.stringify(comparison, null, 2);
}

export function comparisonToCsv(comparison: ExperimentComparison): string {
  const rows: string[] = ["section,key,from,to,delta"];
  for (const diff of comparison.configurationDiffs) {
    rows.push(
      [
        "configuration",
        `${diff.unitId}.${diff.stat}`,
        String(diff.from),
        String(diff.to),
        String(diff.delta),
      ]
        .map(csvEscape)
        .join(","),
    );
  }
  for (const diff of comparison.metricDiffs) {
    rows.push(
      ["metric", diff.metric, String(diff.from), String(diff.to), String(diff.delta)]
        .map(csvEscape)
        .join(","),
    );
  }
  rows.push(
    [
      "cost",
      "cost",
      String(comparison.costDiff.from),
      String(comparison.costDiff.to),
      String(comparison.costDiff.delta),
    ]
      .map(csvEscape)
      .join(","),
  );
  if (comparison.objectiveDiff) {
    rows.push(
      [
        "objective",
        "J",
        String(comparison.objectiveDiff.from),
        String(comparison.objectiveDiff.to),
        String(comparison.objectiveDiff.delta),
      ]
        .map(csvEscape)
        .join(","),
    );
  }
  return rows.join("\n");
}
