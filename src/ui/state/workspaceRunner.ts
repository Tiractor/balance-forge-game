import { trackEvent } from "@/data/analytics/analytics-sink";
import { saveExperimentRecord } from "@/data/repositories/experimentRepository";
import {
  type LevelConfiguration,
  cloneLevelConfiguration,
  createInitialConfiguration,
} from "@/domain/evaluator/configuration";
import { type EvaluationOptions, evaluateLevel } from "@/domain/evaluator/evaluator";
import type { TestAllocation } from "@/domain/evaluator/test-plan";
import { buildLevelJobScenarios } from "@/domain/simulation/level-request";
import type { LevelDefinition } from "@/schemas/level.schema";
import type { ExperimentRecord } from "@/schemas/progress.schema";
import { runSimulationRemote } from "@/workers/simulationClient";
import {
  type RecordParams,
  type RunMode,
  type RunPhase,
  type RunSnapshot,
  currentPatchSlots,
  resolveRunSettings,
  toExperimentRecord,
} from "./workspaceHelpers";

export interface RunnerStatePatch {
  running: { jobId: string; kind: "simulation" | "ga" } | null;
  phase: RunPhase;
  progress: { done: number; total: number };
  error: string | null;
  history: ExperimentRecord[];
}

export type RunnerSet = (partial: Partial<RunnerStatePatch>) => void;
export type RunnerGet = () => { history: ExperimentRecord[] };

export interface RunForLevelParams {
  level: LevelDefinition;
  configuration: LevelConfiguration;
  mode: RunMode;
  evaluationOptions: EvaluationOptions;
  experimentMode: ExperimentRecord["mode"];
  testAllocation: TestAllocation;
  saveHistory: boolean;
  selectedSolution?: ExperimentRecord["selectedSolution"];
  /** v0.3: фоновая диагностика (baseline) без блокирующего оверлея и события запуска. */
  silent?: boolean;
  jobId: string;
  set: RunnerSet;
  get: RunnerGet;
}

/** Запуск симуляции уровня в воркере с сохранением истории и событиями аналитики. */
export async function runSimulationForLevel(
  params: RunForLevelParams,
): Promise<RunSnapshot | null> {
  const {
    level,
    configuration,
    mode,
    evaluationOptions,
    experimentMode,
    testAllocation,
    saveHistory,
    selectedSolution,
    silent = false,
    jobId,
    set,
    get,
  } = params;
  const { simulations, seedValue } = resolveRunSettings(level, mode);
  const scenarios = buildLevelJobScenarios(level, configuration, {
    testAllocation: mode === "baseline" ? undefined : testAllocation,
    pilotOnly: mode === "baseline",
  });
  let total = 0;
  for (const scenario of scenarios) {
    total += scenario.simulations ?? simulations;
  }
  const startedAt = Date.now();
  if (!silent) {
    set({
      running: { jobId, kind: "simulation" },
      phase: mode,
      progress: { done: 0, total },
      error: null,
    });
    trackEvent(
      "simulation_started",
      { mode, scenarios: scenarios.length, simulations: total },
      level.levelId,
    );
  }
  try {
    const response = await runSimulationRemote(
      {
        jobId,
        levelId: level.levelId,
        seed: seedValue,
        rRange: [level.simulation.rRange[0], level.simulation.rRange[1]],
        simulations,
        scenarios,
      },
      (event) => {
        if (!silent && event.jobId === jobId) {
          set({ progress: { done: event.done, total: event.total } });
        }
      },
    );
    const evaluation = evaluateLevel(level, configuration, response.results, evaluationOptions);
    const snapshot: RunSnapshot = {
      mode,
      simulations,
      seedValue,
      configuration: cloneLevelConfiguration(configuration),
      results: response.results,
      evaluation,
      timestamp: Date.now(),
    };

    if (saveHistory) {
      const initial = createInitialConfiguration(level);
      const records: ExperimentRecord[] = [];
      for (const task of level.tasks) {
        const taskConfig = configuration[task.taskId];
        const taskResults = response.results[task.taskId] ?? {};
        const taskEvaluation = evaluation.tasks.find((item) => item.taskId === task.taskId);
        if (!taskConfig || !taskEvaluation) {
          continue;
        }
        const recordParams: RecordParams = {
          levelId: level.levelId,
          task,
          initialConfig: initial[task.taskId],
          currentConfig: taskConfig,
          results: taskResults,
          taskEvaluation,
          mode: experimentMode,
          seedValue,
          patchSlotsUsed: currentPatchSlots(level, configuration),
          configSource: experimentMode === "ga" ? "ga" : "manual",
        };
        if (level.patchSlots) {
          recordParams.patchSlotsLimit = level.patchSlots.limit;
        }
        if (selectedSolution !== undefined) {
          recordParams.selectedSolution = selectedSolution;
        }
        records.push(toExperimentRecord(recordParams));
      }
      for (const record of records) {
        try {
          await saveExperimentRecord(record);
        } catch {
          // История экспериментов не критична для игрового цикла.
        }
      }
      set({ history: [...get().history, ...records].slice(-30) });
    }

    if (!silent) {
      trackEvent(
        "simulation_completed",
        {
          mode,
          simulations: total,
          durationMs: Date.now() - startedAt,
          cost: evaluation.tasks.reduce((sum, task) => sum + task.cost, 0),
        },
        level.levelId,
      );
      set({ running: null, phase: "idle", progress: { done: 0, total: 0 } });
    }
    return snapshot;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (silent) {
      return null;
    }
    set({ running: null, phase: "idle", progress: { done: 0, total: 0 } });
    if (message.includes("cancelled")) {
      set({ error: "Расчёт отменён. Промежуточный результат не засчитан." });
      return null;
    }
    set({ error: `Ошибка симуляции: ${message}` });
    return null;
  }
}
