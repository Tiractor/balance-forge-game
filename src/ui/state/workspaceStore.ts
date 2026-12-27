import { trackEvent } from "@/data/analytics/analytics-sink";
import { getLevelById } from "@/data/levels";
import {
  listExperimentRecords,
  saveExperimentRecord,
} from "@/data/repositories/experimentRepository";
import type { GaProgress, GaResult } from "@/domain/balance/ga-runner";
import {
  type LevelConfiguration,
  applyDerivedStats,
  cloneLevelConfiguration,
  computeTaskCost,
  createInitialConfiguration,
  validateTaskConfiguration,
} from "@/domain/evaluator/configuration";
import {
  type TestAllocation,
  adjustAllocation,
  defaultAllocation,
  normalizeAllocation,
  validateAllocation,
} from "@/domain/evaluator/test-plan";
import { type StatKey, setUnitStat } from "@/domain/types/units";
import type { LevelDefinition } from "@/schemas/level.schema";
import type { ExperimentRecord, LevelProgress } from "@/schemas/progress.schema";
import { cancelBalanceRemote, runBalanceRemote } from "@/workers/balanceClient";
import type { BalanceJobRequest } from "@/workers/protocol";
import { cancelSimulationRemote } from "@/workers/simulationClient";
import { create } from "zustand";
import { useProgressStore } from "./progressStore";
import {
  type CompletionSummary,
  type RunPhase,
  type RunSnapshot,
  type SolutionChoice,
  currentPatchSlots,
  isPhaseRequirementMet,
  queueParameterChange,
  trackPatchPlan,
} from "./workspaceHelpers";
import { submitLevel9Flow } from "./workspaceLevel9";
import { runSimulationForLevel } from "./workspaceRunner";

export type {
  CompletionSummary,
  PhaseRequirementContext,
  RunMode,
  RunPhase,
  RunSnapshot,
  SolutionChoice,
} from "./workspaceHelpers";
export { isPhaseRequirementMet } from "./workspaceHelpers";

export interface GaWorkspaceState {
  status: "idle" | "running" | "done" | "error";
  progress: GaProgress | null;
  result: GaResult | null;
}

export interface WorkspaceState {
  levelId: string | null;
  activeTaskId: string | null;
  configuration: LevelConfiguration;
  testAllocation: TestAllocation;
  preview: RunSnapshot | null;
  previewStale: boolean;
  baseline: RunSnapshot | null;
  baselineLoading: boolean;
  submission: RunSnapshot | null;
  alternativeSubmission: RunSnapshot | null;
  completion: CompletionSummary | null;
  resultsVisible: boolean;
  running: { jobId: string; kind: "simulation" | "ga" } | null;
  phase: RunPhase;
  progress: { done: number; total: number };
  ga: GaWorkspaceState;
  manualSimulationDone: boolean;
  selectedSolution: SolutionChoice | null;
  comparisonViewed: boolean;
  error: string | null;
  history: ExperimentRecord[];
  diagnosticAnswer: string | null;
  viewedDiagnostics: string[];
  phaseIndex: number;
  levelStartedAt: number | null;

  openLevel: (levelId: string) => Promise<void>;
  closeLevel: () => void;
  setActiveTask: (taskId: string) => void;
  setStat: (taskId: string, unitId: string, stat: StatKey, value: number) => void;
  resetConfiguration: () => void;
  adjustTestAllocation: (scenarioId: string, direction: 1 | -1) => void;
  resetTestAllocation: () => void;
  ensureBaseline: () => Promise<void>;
  setDiagnosticAnswer: (optionId: string) => void;
  markDiagnosticViewed: (materialId: string) => void;
  setPhase: (index: number) => void;
  selectSolution: (solution: SolutionChoice) => void;
  markComparisonViewed: () => void;
  runPreview: () => Promise<void>;
  submitSolution: () => Promise<void>;
  cancelRun: () => void;
  runAutoBalance: () => Promise<void>;
  closeResults: () => void;
  clearError: () => void;
}

let idCounter = 0;

function nextId(prefix: string): string {
  idCounter += 1;
  return `${prefix}-${Date.now()}-${idCounter}`;
}

function requireLevel(levelId: string | null): LevelDefinition {
  if (!levelId) {
    throw new Error("Уровень не открыт");
  }
  return getLevelById(levelId);
}

function normalizeRuntimeAllocation(
  level: LevelDefinition,
  runtime: LevelProgress | undefined,
): TestAllocation {
  const plan = level.simulation.testPlan;
  if (!plan) {
    return {};
  }
  return normalizeAllocation(plan, runtime?.testAllocation ?? null);
}

function currentLevelSlots(level: LevelDefinition, configuration: LevelConfiguration): number {
  return currentPatchSlots(level, configuration);
}

function sumTaskCost(level: LevelDefinition, configuration: LevelConfiguration): number {
  let cost = 0;
  for (const task of level.tasks) {
    const config = configuration[task.taskId];
    if (config) {
      cost += computeTaskCost(task, config);
    }
  }
  return cost;
}

function persistRuntime(levelId: string, patch: Partial<LevelProgress>): void {
  void useProgressStore.getState().saveRuntime(levelId, patch);
}

export const useWorkspaceStore = create<WorkspaceState>((set, get) => ({
  levelId: null,
  activeTaskId: null,
  configuration: {},
  testAllocation: {},
  preview: null,
  previewStale: false,
  baseline: null,
  baselineLoading: false,
  submission: null,
  alternativeSubmission: null,
  completion: null,
  resultsVisible: false,
  running: null,
  phase: "idle",
  progress: { done: 0, total: 0 },
  ga: { status: "idle", progress: null, result: null },
  manualSimulationDone: false,
  selectedSolution: null,
  comparisonViewed: false,
  error: null,
  history: [],
  diagnosticAnswer: null,
  viewedDiagnostics: [],
  phaseIndex: 0,
  levelStartedAt: null,

  async openLevel(levelId) {
    const level = getLevelById(levelId);
    let history: ExperimentRecord[] = [];
    try {
      history = await listExperimentRecords(levelId);
    } catch {
      history = [];
    }
    const runtime = useProgressStore.getState().levels[levelId];
    const startedAt = Date.now();
    set({
      levelId,
      activeTaskId: level.tasks[0].taskId,
      configuration: createInitialConfiguration(level),
      testAllocation: normalizeRuntimeAllocation(level, runtime),
      preview: null,
      previewStale: false,
      baseline: null,
      baselineLoading: false,
      submission: null,
      alternativeSubmission: null,
      completion: null,
      resultsVisible: false,
      running: null,
      phase: "idle",
      progress: { done: 0, total: 0 },
      ga: { status: "idle", progress: null, result: null },
      manualSimulationDone: false,
      selectedSolution: null,
      comparisonViewed: false,
      error: null,
      history,
      diagnosticAnswer: runtime?.diagnosticAnswer ?? null,
      viewedDiagnostics: runtime?.viewedDiagnostics ?? [],
      phaseIndex: runtime?.phaseIndex ?? 0,
      levelStartedAt: startedAt,
    });
    trackEvent("level_started", { startedAt }, levelId);
  },

  closeLevel() {
    set({ levelId: null, running: null, resultsVisible: false, preview: null, baseline: null });
  },

  setActiveTask(taskId) {
    set({ activeTaskId: taskId });
  },

  setStat(taskId, unitId, stat, value) {
    const state = get();
    const level = requireLevel(state.levelId);
    const task = level.tasks.find((item) => item.taskId === taskId);
    if (!task) {
      return;
    }
    const configuration = cloneLevelConfiguration(state.configuration);
    const stats = configuration[taskId]?.[unitId];
    if (!stats) {
      return;
    }
    const initial = task.units.find((unit) => unit.id === unitId)?.stats[stat];
    setUnitStat(stats, stat, value);
    applyDerivedStats(task, configuration[taskId]);
    set({
      configuration,
      previewStale: state.preview !== null,
      submission: null,
      alternativeSubmission: null,
      completion: null,
      error: null,
      selectedSolution: level.levelId === "level-09" ? null : state.selectedSolution,
    });
    if (initial !== undefined && state.levelId) {
      queueParameterChange({
        levelId: state.levelId,
        taskId,
        unitId,
        stat,
        from: initial,
        to: value,
      });
    }
  },

  resetConfiguration() {
    const state = get();
    const level = requireLevel(state.levelId);
    set({
      configuration: createInitialConfiguration(level),
      preview: null,
      previewStale: false,
      submission: null,
      alternativeSubmission: null,
      completion: null,
      error: null,
      selectedSolution: null,
    });
  },

  adjustTestAllocation(scenarioId, direction) {
    const state = get();
    const level = requireLevel(state.levelId);
    const plan = level.simulation.testPlan;
    if (!plan || state.running) {
      return;
    }
    const next = adjustAllocation(plan, state.testAllocation, scenarioId, direction);
    const changed = plan.scenarios.some(
      (scenario) => next[scenario.id] !== state.testAllocation[scenario.id],
    );
    if (!changed) {
      return;
    }
    set({ testAllocation: next, previewStale: state.preview !== null, error: null });
    persistRuntime(level.levelId, { testAllocation: next });
  },

  resetTestAllocation() {
    const state = get();
    const level = requireLevel(state.levelId);
    const plan = level.simulation.testPlan;
    if (!plan || state.running) {
      return;
    }
    const next = defaultAllocation(plan);
    set({ testAllocation: next, previewStale: state.preview !== null, error: null });
    persistRuntime(level.levelId, { testAllocation: next });
  },

  async ensureBaseline() {
    const state = get();
    if (!state.levelId || state.baseline || state.baselineLoading || state.running) {
      return;
    }
    const level = requireLevel(state.levelId);
    if (level.diagnostics.length === 0 && !level.phases && !level.diagnosticQuestion) {
      return;
    }
    set({ baselineLoading: true });
    const snapshot = await runSimulationForLevel({
      level,
      configuration: createInitialConfiguration(level),
      mode: "baseline",
      evaluationOptions: {},
      experimentMode: "preview",
      testAllocation: state.testAllocation,
      saveHistory: false,
      silent: true,
      jobId: nextId("baseline"),
      set,
      get,
    });
    set({ baseline: snapshot, baselineLoading: false });
  },

  setDiagnosticAnswer(optionId) {
    const state = get();
    const level = requireLevel(state.levelId);
    const question = level.diagnosticQuestion;
    if (!question) {
      return;
    }
    set({ diagnosticAnswer: optionId, error: null });
    persistRuntime(level.levelId, { diagnosticAnswer: optionId });
    const payload: Record<string, unknown> = {
      questionId: question.id,
      optionId,
      levelId: level.levelId,
    };
    if (question.correctOptionId !== undefined) {
      payload.correct = optionId === question.correctOptionId;
    }
    trackEvent("hypothesis_selected", payload, level.levelId);
  },

  markDiagnosticViewed(materialId) {
    const state = get();
    const level = requireLevel(state.levelId);
    if (state.viewedDiagnostics.includes(materialId)) {
      return;
    }
    const material = level.diagnostics.find((item) => item.id === materialId);
    const viewed = [...state.viewedDiagnostics, materialId];
    set({ viewedDiagnostics: viewed });
    persistRuntime(level.levelId, { viewedDiagnostics: viewed });
    trackEvent(
      "diagnostic_opened",
      { materialId, kind: material?.kind ?? "unknown" },
      level.levelId,
    );
  },

  setPhase(index) {
    const state = get();
    const level = requireLevel(state.levelId);
    const stages = level.phases?.stages;
    if (!stages || state.running) {
      return;
    }
    const target = Math.max(0, Math.min(stages.length - 1, index));
    const context = {
      viewedDiagnostics: state.viewedDiagnostics,
      diagnosticAnswer: state.diagnosticAnswer,
      preview: state.preview,
      previewStale: state.previewStale,
      configuration: state.configuration,
    };
    if (target > state.phaseIndex) {
      for (let stageIndex = state.phaseIndex + 1; stageIndex <= target; stageIndex += 1) {
        if (!isPhaseRequirementMet(level, stageIndex, context)) {
          set({
            error: `Этап недоступен: выполните условие «${stages[stageIndex].title}».`,
          });
          return;
        }
      }
    }
    set({ phaseIndex: target, error: null });
    persistRuntime(level.levelId, { phaseIndex: target });
  },

  selectSolution(solution) {
    const state = get();
    const level = requireLevel(state.levelId);
    if (level.levelId !== "level-09" || state.running) {
      return;
    }
    if (!state.ga.result && solution === "auto") {
      set({ error: "Сначала запустите автоматическую балансировку (GA)." });
      return;
    }
    set({ selectedSolution: solution, error: null });
  },

  markComparisonViewed() {
    if (get().comparisonViewed) {
      return;
    }
    set({ comparisonViewed: true });
  },

  async runPreview() {
    const state = get();
    const level = requireLevel(state.levelId);
    if (state.running) {
      return;
    }
    const plan = level.simulation.testPlan;
    if (plan) {
      const errors = validateAllocation(plan, state.testAllocation);
      if (errors.length > 0) {
        set({ error: errors[0] });
        return;
      }
    }
    trackPatchPlan(level, state.configuration);
    const snapshot = await runSimulationForLevel({
      level,
      configuration: state.configuration,
      mode: "preview",
      evaluationOptions: { gaCompleted: state.ga.result !== null },
      experimentMode: level.levelId === "level-09" ? "manual" : "preview",
      testAllocation: state.testAllocation,
      saveHistory: true,
      jobId: nextId("preview"),
      set,
      get,
    });
    if (snapshot) {
      set({
        preview: snapshot,
        previewStale: false,
        manualSimulationDone: state.manualSimulationDone || level.levelId === "level-09",
      });
    }
  },

  async submitSolution() {
    const state = get();
    const level = requireLevel(state.levelId);
    if (state.running) {
      return;
    }
    for (const task of level.tasks) {
      const taskConfig = state.configuration[task.taskId];
      const errors = validateTaskConfiguration(task, taskConfig);
      if (errors.length > 0) {
        set({ error: `Недопустимая конфигурация: ${errors[0]}` });
        return;
      }
    }
    const question = level.diagnosticQuestion;
    if (question?.correctOptionId !== undefined && state.diagnosticAnswer === null) {
      set({ error: "Перед финальной отправкой выберите гипотезу в диагностическом вопросе." });
      return;
    }
    const plan = level.simulation.testPlan;
    if (plan) {
      const errors = validateAllocation(plan, state.testAllocation);
      if (errors.length > 0) {
        set({ error: errors[0] });
        return;
      }
    }
    const slotsUsed = currentLevelSlots(level, state.configuration);
    for (const task of level.tasks) {
      const taskConfig = state.configuration[task.taskId];
      const cost = computeTaskCost(task, taskConfig);
      for (const constraint of task.constraints) {
        if (constraint.type === "costAtMost" && cost > constraint.value) {
          set({
            error: `Отправка заблокирована: ${constraint.label} (C = ${cost} > ${constraint.value}).`,
          });
          return;
        }
        if (constraint.type === "patchSlotsAtMost" && slotsUsed > constraint.value) {
          set({
            error: `Отправка заблокирована: ${constraint.label} (слотов ${slotsUsed} > ${constraint.value}).`,
          });
          return;
        }
      }
    }
    trackPatchPlan(level, state.configuration);
    if (level.levelId === "level-09") {
      await submitLevel9Flow(level, set, get);
      return;
    }
    const snapshot = await runSimulationForLevel({
      level,
      configuration: state.configuration,
      mode: "evaluation",
      evaluationOptions: {},
      experimentMode: "evaluation",
      testAllocation: state.testAllocation,
      saveHistory: true,
      jobId: nextId("evaluation"),
      set,
      get,
    });
    if (!snapshot) {
      return;
    }
    const failedBlocking: string[] = [];
    for (const taskEvaluation of snapshot.evaluation.tasks) {
      for (const check of taskEvaluation.blocking) {
        if (!check.passed) {
          failedBlocking.push(`${check.label}: ${check.actual} (требуется ${check.target})`);
        }
      }
    }
    if (failedBlocking.length > 0) {
      set({
        submission: snapshot,
        completion: null,
        resultsVisible: true,
        error: `Отправка заблокирована: ${failedBlocking[0]}`,
      });
      return;
    }
    trackEvent(
      "experiment_submitted",
      {
        stars: snapshot.evaluation.stars,
        cost: sumTaskCost(level, state.configuration),
        mode: "evaluation",
        patchSlots: slotsUsed,
      },
      level.levelId,
    );
    const outcome = await useProgressStore
      .getState()
      .applyCompletion(level.levelId, snapshot.evaluation, {
        durationMs: state.levelStartedAt !== null ? Date.now() - state.levelStartedAt : undefined,
      });
    set({
      submission: snapshot,
      alternativeSubmission: null,
      completion: {
        previousStars: outcome.previousStars,
        newStars: outcome.newStars,
        xpGain: outcome.xpGain,
        newAchievements: outcome.newAchievements,
        evaluation: snapshot.evaluation,
      },
      resultsVisible: true,
    });
  },

  cancelRun() {
    const running = get().running;
    if (!running) {
      return;
    }
    if (running.kind === "simulation") {
      cancelSimulationRemote(running.jobId);
    } else {
      cancelBalanceRemote(running.jobId);
    }
  },

  async runAutoBalance() {
    const state = get();
    const level = requireLevel(state.levelId);
    if (state.running) {
      return;
    }
    const genetic = level.genetic;
    const task = level.tasks[0];
    if (!genetic || !task.objective) {
      set({ error: "Автоматическая балансировка недоступна для этого уровня" });
      return;
    }
    const initialConfiguration = createInitialConfiguration(level).main;
    const jobId = nextId("ga");
    const request: BalanceJobRequest = {
      jobId,
      levelId: level.levelId,
      task,
      initialConfiguration,
      simulation: {
        trainingSeed: level.simulation.trainingSeed ?? level.seed,
        gaSeed: level.simulation.gaSeed ?? level.seed,
        rRange: level.simulation.rRange,
        candidateSimulations: genetic.candidateSimulations,
      },
      genetic,
    };
    const total = genetic.populationSize * genetic.maxGenerations;
    set({
      running: { jobId, kind: "ga" },
      ga: { status: "running", progress: null, result: null },
      phase: "idle",
      progress: { done: 0, total },
      error: null,
    });
    trackEvent(
      "optimizer_used",
      { populationSize: genetic.populationSize, maxGenerations: genetic.maxGenerations },
      level.levelId,
    );
    try {
      const result = await runBalanceRemote(request, (event) => {
        if (event.jobId !== jobId) {
          return;
        }
        set({
          ga: { status: "running", progress: event, result: null },
          progress: { done: event.done, total: event.total },
        });
      });
      const cost = computeTaskCost(task, result.bestConfiguration);
      const record: ExperimentRecord = {
        experimentId: nextId("exp"),
        levelId: level.levelId,
        taskId: task.taskId,
        mode: "ga",
        initialConfiguration,
        modifiedConfiguration: result.bestConfiguration,
        results: {},
        metrics: result.bestMetrics,
        objectiveValue: result.bestObjectiveTraining,
        cost,
        seed: level.simulation.trainingSeed ?? level.seed,
        timestamp: Date.now(),
        configSource: "ga",
        gaHistory: result.history,
      };
      try {
        await saveExperimentRecord(record);
      } catch {
        // История экспериментов не критична для игрового цикла.
      }
      trackEvent(
        "optimizer_used",
        {
          generations: result.generations,
          evaluations: result.evaluations,
          bestObjective: result.bestObjectiveTraining,
          stopReason: result.stopReason,
        },
        level.levelId,
      );
      set({
        running: null,
        progress: { done: 0, total: 0 },
        ga: { status: "done", progress: null, result },
        history: [...get().history, record].slice(-30),
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      set({ running: null, progress: { done: 0, total: 0 } });
      if (message.includes("cancelled")) {
        set({
          ga: { status: "idle", progress: null, result: null },
          error: "Автоматическая балансировка отменена.",
        });
      } else {
        set({
          ga: { status: "error", progress: null, result: null },
          error: `Ошибка GA: ${message}`,
        });
      }
    }
  },

  closeResults() {
    set({ resultsVisible: false });
  },

  clearError() {
    set({ error: null });
  },
}));
