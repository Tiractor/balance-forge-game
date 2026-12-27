import { computeJ } from "@/domain/balance/objective";
import type { ScenarioOutcome } from "@/domain/simulation/engine";
import type { TaskConfiguration } from "@/domain/simulation/scenarios";
import type { LevelDefinition, TaskDefinition } from "@/schemas/level.schema";
import { type CheckResult, evaluateCheck } from "./checks";
import {
  type LevelConfiguration,
  computeTaskCost,
  countLevelModifiedSlots,
  countModifiedSlots,
} from "./configuration";
import { buildTaskMetrics } from "./metrics";

export type StarCount = 0 | 1 | 2 | 3;

export interface TaskEvaluation {
  taskId: string;
  stars: StarCount;
  cost: number;
  metrics: Record<string, number>;
  objective?: number;
  blocking: CheckResult[];
  blockingPassed: boolean;
  checks: Array<CheckResult & { tier: "one" | "two" | "three" }>;
  passedChecks: CheckResult[];
  failedChecks: CheckResult[];
}

export interface LevelEvaluation {
  levelId: string;
  stars: StarCount;
  tasks: TaskEvaluation[];
}

export interface EvaluationOptions {
  /** Уровень 9: алгоритм успешно завершил поиск и вернул допустимую конфигурацию. */
  gaCompleted?: boolean;
  /** Уровень 9: ручная конфигурация сохранена и проверена на Validation Seed. */
  manualValidated?: boolean;
  /** Уровень 9: GA-конфигурация проверена на Validation Seed. */
  gaValidated?: boolean;
  /** Уровень 9: игрок выбрал итоговое решение. */
  solutionSelected?: boolean;
  /** Уровень 5 (patchSlots.scope = level): общее число занятых слотов по уровню. */
  levelPatchSlots?: number;
}

/** Целевая функция J уровня 9 (LDD v0.2 §Level 9). */
export function computeObjective(
  task: TaskDefinition,
  metrics: Record<string, number>,
  cost: number,
): number | undefined {
  const objective = task.objective;
  if (!objective || objective.type !== "j-distance") {
    return undefined;
  }
  const winRate = metrics.wr ?? 0;
  const averageRounds = metrics.averageRounds ?? 0;
  return computeJ(objective, winRate, averageRounds, cost);
}

export function evaluateTask(
  task: TaskDefinition,
  config: TaskConfiguration,
  outcomes: Record<string, ScenarioOutcome>,
  options: EvaluationOptions = {},
): TaskEvaluation {
  const cost = computeTaskCost(task, config);
  const metrics = buildTaskMetrics(task, config, outcomes);
  const patchSlots = options.levelPatchSlots ?? countModifiedSlots(task, config);
  metrics.patchSlots = patchSlots;
  metrics.gaCompleted = options.gaCompleted ? 1 : 0;
  metrics.manualValidated = options.manualValidated ? 1 : 0;
  metrics.gaValidated = options.gaValidated ? 1 : 0;
  metrics.solutionSelected = options.solutionSelected ? 1 : 0;
  const objective = computeObjective(task, metrics, cost);
  const ctx = {
    metrics,
    config,
    cost,
    patchSlots,
    references: task.references,
    objective,
  };

  const blocking = task.constraints.map((check) => evaluateCheck(check, ctx));
  const evaluateTier = (
    checks: TaskDefinition["starConditions"]["one"],
    tier: "one" | "two" | "three",
  ) => checks.map((check) => ({ ...evaluateCheck(check, ctx), tier }));

  const one = evaluateTier(task.starConditions.one, "one");
  const two = evaluateTier(task.starConditions.two, "two");
  const three = evaluateTier(task.starConditions.three, "three");
  const checks = [...one, ...two, ...three];

  const allOne = one.every((check) => check.passed);
  const allTwo = two.every((check) => check.passed);
  const allThree = three.every((check) => check.passed);
  const blockingPassed = blocking.every((check) => check.passed);

  let stars: StarCount = 0;
  if (blockingPassed && allOne) {
    stars = 1;
    if (allTwo) {
      stars = 2;
      if (allThree) {
        stars = 3;
      }
    }
  }

  return {
    taskId: task.taskId,
    stars,
    cost,
    metrics,
    objective,
    blocking,
    blockingPassed,
    checks,
    passedChecks: checks.filter((check) => check.passed),
    failedChecks: checks.filter((check) => !check.passed),
  };
}

export function evaluateLevel(
  level: LevelDefinition,
  configuration: LevelConfiguration,
  results: Record<string, Record<string, ScenarioOutcome>>,
  options: EvaluationOptions = {},
): LevelEvaluation {
  const levelPatchSlots =
    level.patchSlots?.scope === "level"
      ? countLevelModifiedSlots(level, configuration)
      : options.levelPatchSlots;
  const taskOptions: EvaluationOptions = { ...options, levelPatchSlots };
  const tasks = level.tasks.map((task) => {
    const config = configuration[task.taskId];
    if (!config) {
      throw new Error(`Нет конфигурации задачи "${task.taskId}"`);
    }
    const outcomes = results[task.taskId];
    if (!outcomes) {
      throw new Error(`Нет результатов симуляции задачи "${task.taskId}"`);
    }
    return evaluateTask(task, config, outcomes, taskOptions);
  });

  // Math.min по значениям 0..3 всегда возвращает допустимый StarCount.
  const stars: StarCount =
    level.aggregation === "min"
      ? (Math.min(...tasks.map((task) => task.stars)) as StarCount)
      : tasks[0].stars;

  return { levelId: level.levelId, stars, tasks };
}
