import { trackEvent } from "@/data/analytics/analytics-sink";
import type { LevelConfiguration } from "@/domain/evaluator/configuration";
import {
  type EvaluationOptions,
  type LevelEvaluation,
  evaluateLevel,
} from "@/domain/evaluator/evaluator";
import type { SimulationJobResults } from "@/domain/simulation/engine";
import type { LevelDefinition } from "@/schemas/level.schema";
import { useProgressStore } from "./progressStore";
import { currentPatchSlots } from "./workspaceHelpers";
import { runSimulationForLevel } from "./workspaceRunner";
import type { WorkspaceState } from "./workspaceStore";

type SetState = (partial: Partial<WorkspaceState>) => void;
type GetState = () => WorkspaceState;

function evaluateWithFlags(
  level: LevelDefinition,
  snapshot: { configuration: LevelConfiguration; results: SimulationJobResults },
  options: EvaluationOptions,
): LevelEvaluation {
  return evaluateLevel(level, snapshot.configuration, snapshot.results, options);
}

/**
 * v0.3: отправка решения уровня 9 (LDD v0.3.10).
 * GA обязателен; ручная и автоматическая конфигурации валидируются на Validation Seed;
 * итоговая оценка считается по выбранному игроком решению.
 */
export async function submitLevel9Flow(
  level: LevelDefinition,
  set: SetState,
  get: GetState,
): Promise<void> {
  const state = get();
  const task = level.tasks[0];
  if (!state.ga.result) {
    set({ error: "Автоматическая балансировка обязательна: запустите GA перед отправкой." });
    return;
  }
  if (state.selectedSolution === null) {
    set({ error: "Выберите итоговое решение: ручную или автоматическую конфигурацию." });
    return;
  }
  const gaConfiguration: LevelConfiguration = {
    [task.taskId]: state.ga.result.bestConfiguration,
  };
  const manualSnapshot = await runSimulationForLevel({
    level,
    configuration: state.configuration,
    mode: "evaluation",
    evaluationOptions: { gaCompleted: true },
    experimentMode: "manual",
    testAllocation: state.testAllocation,
    saveHistory: true,
    selectedSolution: state.selectedSolution,
    jobId: `level9-manual-${Date.now()}`,
    set,
    get,
  });
  if (!manualSnapshot) {
    return;
  }
  const gaSnapshot = await runSimulationForLevel({
    level,
    configuration: gaConfiguration,
    mode: "evaluation",
    evaluationOptions: { gaCompleted: true },
    experimentMode: "ga",
    testAllocation: state.testAllocation,
    saveHistory: true,
    selectedSolution: state.selectedSolution,
    jobId: `level9-ga-${Date.now()}`,
    set,
    get,
  });
  if (!gaSnapshot) {
    return;
  }

  const finalOptions: EvaluationOptions = {
    gaCompleted: true,
    manualValidated: true,
    gaValidated: true,
    solutionSelected: true,
  };
  const manualFinal = {
    ...manualSnapshot,
    evaluation: evaluateWithFlags(level, manualSnapshot, finalOptions),
  };
  const gaFinal = {
    ...gaSnapshot,
    evaluation: evaluateWithFlags(level, gaSnapshot, finalOptions),
  };
  const chosen = state.selectedSolution === "manual" ? manualFinal : gaFinal;
  const alternative = state.selectedSolution === "manual" ? gaFinal : manualFinal;

  trackEvent(
    "experiment_submitted",
    {
      stars: chosen.evaluation.stars,
      mode: "evaluation",
      selectedSolution: state.selectedSolution,
      patchSlots: currentPatchSlots(level, chosen.configuration),
      gaGenerations: state.ga.result.generations,
    },
    level.levelId,
  );

  const outcome = await useProgressStore
    .getState()
    .applyCompletion(level.levelId, chosen.evaluation, {
      humanVsMachine: state.comparisonViewed,
      durationMs: state.levelStartedAt !== null ? Date.now() - state.levelStartedAt : undefined,
    });
  set({
    submission: chosen,
    alternativeSubmission: alternative,
    completion: {
      previousStars: outcome.previousStars,
      newStars: outcome.newStars,
      xpGain: outcome.xpGain,
      newAchievements: outcome.newAchievements,
      evaluation: chosen.evaluation,
    },
    resultsVisible: true,
    error: null,
  });
}
