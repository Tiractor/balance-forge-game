import { z } from "zod";

export const unitStatsPlainSchema = z.object({
  hp: z.number().int().min(1).max(250),
  attack: z.number().int().min(0).max(40),
  defense: z.number().int().min(0).max(60),
  speed: z.number().int().min(0).max(20),
  armorPenetration: z.number().min(0).max(0.5),
});

export const simulationResultPlainSchema = z.object({
  totalSimulations: z.number().int().positive(),
  wins: z.number().int().nonnegative(),
  losses: z.number().int().nonnegative(),
  draws: z.number().int().nonnegative(),
  winRate: z.number().min(0).max(1),
  lossRate: z.number().min(0).max(1),
  drawRate: z.number().min(0).max(1),
  averageRounds: z.number(),
  averageTtk: z.number(),
  averageDamage: z.number(),
  standardDeviation: z.number(),
  confidenceIntervalLower: z.number().min(0).max(1),
  confidenceIntervalUpper: z.number().min(0).max(1),
  seed: z.number().int(),
  // v0.3: расширенные метрики (optional для совместимости со старыми записями).
  averageDamageDealtByUnitId: z.record(z.string(), z.number()).optional(),
  averageDamageReceivedByUnitId: z.record(z.string(), z.number()).optional(),
  ttkMin: z.number().optional(),
  ttkMax: z.number().optional(),
  ttkMean: z.number().optional(),
  ttkStdDev: z.number().optional(),
  ttkHistogram: z
    .array(z.object({ attacks: z.number().int(), count: z.number().int() }))
    .optional(),
});

export const levelProgressSchema = z.object({
  levelId: z.string().min(1),
  stars: z.number().int().min(0).max(3),
  attempts: z.number().int().nonnegative(),
  completed: z.boolean(),
  humanVsMachineDone: z.boolean().default(false),
  updatedAt: z.number(),
  /** v0.3: звёзды подзаданий уровня 5. */
  taskStars: z.record(z.string(), z.number().int().min(0).max(3)).optional(),
  /** v0.3: сохранённое состояние фаз уровня (6, 10). */
  phaseIndex: z.number().int().nonnegative().optional(),
  diagnosticAnswer: z.string().optional(),
  viewedDiagnostics: z.array(z.string()).optional(),
  testAllocation: z.record(z.string(), z.number().int().nonnegative()).optional(),
});

export const playerProgressSchema = z.object({
  id: z.literal("player"),
  totalExperience: z.number().int().nonnegative(),
  totalStars: z.number().int().nonnegative(),
  achievements: z.array(z.string()),
  /** Даты первого получения достижений (id → timestamp). Optional для совместимости со старыми сохранениями. */
  achievementDates: z.record(z.string(), z.number()).optional(),
  fullVersionUnlocked: z.boolean(),
  updatedAt: z.number(),
});

export const experimentRecordSchema = z.object({
  experimentId: z.string().min(1),
  levelId: z.string().min(1),
  taskId: z.string().min(1),
  mode: z.enum(["preview", "evaluation", "manual", "ga"]),
  initialConfiguration: z.record(z.string(), unitStatsPlainSchema),
  modifiedConfiguration: z.record(z.string(), unitStatsPlainSchema),
  results: z.record(z.string(), simulationResultPlainSchema),
  metrics: z.record(z.number()),
  objectiveValue: z.number().optional(),
  cost: z.number(),
  stars: z.number().int().min(0).max(3).optional(),
  seed: z.number().int(),
  timestamp: z.number(),
  // v0.3: optional-поля Patch Plan / выбора решения / истории GA.
  patchSlotsUsed: z.number().int().nonnegative().optional(),
  patchSlotsLimit: z.number().int().positive().optional(),
  selectedSolution: z.enum(["manual", "auto"]).optional(),
  configSource: z.enum(["manual", "ga", "initial"]).optional(),
  scenarioIds: z.array(z.string()).optional(),
  gaHistory: z.array(z.number()).optional(),
});

export const progressExportSchemaV1 = z.object({
  version: z.literal(1),
  exportedAt: z.number(),
  player: playerProgressSchema,
  levels: z.array(levelProgressSchema),
});

export const progressExportSchema = z.object({
  version: z.literal(2),
  exportedAt: z.number(),
  player: playerProgressSchema,
  levels: z.array(levelProgressSchema),
  /** v0.3: архивная история кампании v0.2 не смешивается с активным прогрессом. */
  archive: z
    .object({
      player: playerProgressSchema.optional(),
      levels: z.array(levelProgressSchema),
      archivedAt: z.number(),
    })
    .optional(),
});

export const analyticsEventSchema = z.object({
  eventId: z.string().min(1),
  name: z.enum([
    "level_started",
    "diagnostic_opened",
    "hypothesis_selected",
    "parameter_changed",
    "patch_plan_created",
    "simulation_started",
    "simulation_completed",
    "experiment_submitted",
    "level_completed",
    "hint_used",
    "optimizer_used",
  ]),
  levelId: z.string().optional(),
  timestamp: z.number(),
  payload: z.record(z.string(), z.unknown()),
});

export type LevelProgress = z.infer<typeof levelProgressSchema>;
export type PlayerProgress = z.infer<typeof playerProgressSchema>;
export type ExperimentRecord = z.infer<typeof experimentRecordSchema>;
export type ProgressExport = z.infer<typeof progressExportSchema>;
export type AnalyticsEvent = z.infer<typeof analyticsEventSchema>;
export type AnalyticsEventName = AnalyticsEvent["name"];
