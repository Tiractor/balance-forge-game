import { trackEvent } from "@/data/analytics/analytics-sink";
import { configHash } from "@/domain/analytics/events";
import {
  type LevelConfiguration,
  computeTaskCost,
  countLevelModifiedSlots,
  countModifiedSlots,
} from "@/domain/evaluator/configuration";
import type { LevelEvaluation, TaskEvaluation } from "@/domain/evaluator/evaluator";
import type { ScenarioOutcome, SimulationJobResults } from "@/domain/simulation/engine";
import type { TaskConfiguration } from "@/domain/simulation/scenarios";
import type { StatKey } from "@/domain/types/units";
import type { LevelDefinition, TaskDefinition } from "@/schemas/level.schema";
import type { ExperimentRecord } from "@/schemas/progress.schema";

export type RunMode = "preview" | "evaluation" | "baseline";
export type SolutionChoice = "manual" | "auto";
export type RunPhase = "idle" | "preview" | "evaluation" | "baseline";

export interface RunSnapshot {
  mode: RunMode;
  simulations: number;
  seedValue: number;
  configuration: LevelConfiguration;
  results: SimulationJobResults;
  evaluation: LevelEvaluation;
  timestamp: number;
}

export interface CompletionSummary {
  previousStars: number;
  newStars: number;
  xpGain: number;
  newAchievements: string[];
  evaluation: LevelEvaluation;
}

export interface PhaseRequirementContext {
  viewedDiagnostics: string[];
  diagnosticAnswer: string | null;
  preview: RunSnapshot | null;
  previewStale: boolean;
  configuration: LevelConfiguration;
}

/** v0.3: требование этапа выполнено? Используется для блокировки перехода вперёд. */
export function isPhaseRequirementMet(
  level: LevelDefinition,
  stageIndex: number,
  ctx: PhaseRequirementContext,
): boolean {
  const stage = level.phases?.stages[stageIndex];
  if (!stage) {
    return true;
  }
  switch (stage.requirement) {
    case "none":
      return true;
    case "diagnostics-viewed": {
      const ids = level.diagnostics.map((material) => material.id);
      return ids.length === 0 || ids.every((id) => ctx.viewedDiagnostics.includes(id));
    }
    case "hypothesis-selected":
      return ctx.diagnosticAnswer !== null;
    case "patch-created":
      return countLevelModifiedSlots(level, ctx.configuration) > 0;
    case "preview-completed":
      return ctx.preview !== null && !ctx.previewStale;
  }
}

export interface PendingParameterChange {
  levelId: string;
  taskId: string;
  unitId: string;
  stat: StatKey;
  from: number;
  to: number;
}

const pendingParameterChanges = new Map<string, PendingParameterChange>();
let parameterChangeTimer: ReturnType<typeof setTimeout> | null = null;

function flushParameterChanges(): void {
  if (parameterChangeTimer !== null) {
    clearTimeout(parameterChangeTimer);
    parameterChangeTimer = null;
  }
  if (pendingParameterChanges.size === 0) {
    return;
  }
  const entries = [...pendingParameterChanges.values()];
  pendingParameterChanges.clear();
  for (const change of entries) {
    trackEvent(
      "parameter_changed",
      {
        taskId: change.taskId,
        unitId: change.unitId,
        stat: change.stat,
        from: change.from,
        to: change.to,
      },
      change.levelId,
    );
  }
}

/** v0.3: parameter_changed с debounce 500 мс (AGENTS §18). */
export function queueParameterChange(change: PendingParameterChange): void {
  const key = `${change.levelId}:${change.taskId}:${change.unitId}:${change.stat}`;
  const existing = pendingParameterChanges.get(key);
  pendingParameterChanges.set(key, existing ? { ...existing, to: change.to } : change);
  if (parameterChangeTimer !== null) {
    clearTimeout(parameterChangeTimer);
  }
  parameterChangeTimer = setTimeout(() => {
    parameterChangeTimer = null;
    flushParameterChanges();
  }, 500);
}

const lastPatchPlan = new Map<string, string>();

export function currentPatchSlots(
  level: LevelDefinition,
  configuration: LevelConfiguration,
): number {
  if (level.patchSlots?.scope === "level") {
    return countLevelModifiedSlots(level, configuration);
  }
  let slots = 0;
  for (const task of level.tasks) {
    const config = configuration[task.taskId];
    if (config) {
      slots += countModifiedSlots(task, config);
    }
  }
  return slots;
}

export function currentCost(level: LevelDefinition, configuration: LevelConfiguration): number {
  let cost = 0;
  for (const task of level.tasks) {
    const config = configuration[task.taskId];
    if (config) {
      cost += computeTaskCost(task, config);
    }
  }
  return cost;
}

/** patch_plan_created с дедупликацией по хешу конфигурации (AGENTS §18). */
export function trackPatchPlan(level: LevelDefinition, configuration: LevelConfiguration): void {
  const signature = configHash(configuration);
  if (lastPatchPlan.get(level.levelId) === signature) {
    return;
  }
  lastPatchPlan.set(level.levelId, signature);
  trackEvent(
    "patch_plan_created",
    {
      signature,
      cost: currentCost(level, configuration),
      patchSlots: currentPatchSlots(level, configuration),
      patchSlotsLimit: level.patchSlots?.limit ?? null,
    },
    level.levelId,
  );
}

export function resolveRunSettings(
  level: LevelDefinition,
  mode: RunMode,
): { simulations: number; seedValue: number } {
  if (mode === "evaluation") {
    return {
      simulations: level.simulation.evaluationCount,
      seedValue: level.simulation.evaluationSeed,
    };
  }
  return { simulations: level.simulation.previewCount, seedValue: level.seed };
}

let recordCounter = 0;

export interface RecordParams {
  levelId: string;
  task: TaskDefinition;
  initialConfig: TaskConfiguration;
  currentConfig: TaskConfiguration;
  results: Record<string, ScenarioOutcome>;
  taskEvaluation: TaskEvaluation;
  mode: ExperimentRecord["mode"];
  seedValue: number;
  patchSlotsUsed: number;
  patchSlotsLimit?: number;
  selectedSolution?: SolutionChoice;
  configSource?: ExperimentRecord["configSource"];
  gaHistory?: number[];
}

export function toExperimentRecord(params: RecordParams): ExperimentRecord {
  const {
    levelId,
    task,
    initialConfig,
    currentConfig,
    results,
    taskEvaluation,
    mode,
    seedValue,
    patchSlotsUsed,
    patchSlotsLimit,
    selectedSolution,
    configSource,
    gaHistory,
  } = params;
  recordCounter += 1;
  const resultMap: ExperimentRecord["results"] = {};
  for (const [scenarioId, outcome] of Object.entries(results)) {
    resultMap[scenarioId] = outcome.result;
  }
  const record: ExperimentRecord = {
    experimentId: `exp-${Date.now()}-${recordCounter}`,
    levelId,
    taskId: task.taskId,
    mode,
    initialConfiguration: initialConfig,
    modifiedConfiguration: currentConfig,
    results: resultMap,
    metrics: taskEvaluation.metrics,
    objectiveValue: taskEvaluation.objective,
    cost: taskEvaluation.cost,
    stars: taskEvaluation.stars,
    seed: seedValue,
    timestamp: Date.now(),
    patchSlotsUsed,
    scenarioIds: Object.keys(results),
    configSource: configSource ?? "manual",
  };
  if (patchSlotsLimit !== undefined) {
    record.patchSlotsLimit = patchSlotsLimit;
  }
  if (selectedSolution !== undefined) {
    record.selectedSolution = selectedSolution;
  }
  if (gaHistory !== undefined) {
    record.gaHistory = gaHistory;
  }
  return record;
}
