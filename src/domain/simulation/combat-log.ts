import { type DetailedDuelResult, simulateDetailedDuel } from "@/domain/combat/combat";
import { seed as seedOf } from "@/domain/types/brands";
import type { LevelDefinition, TaskDefinition } from "@/schemas/level.schema";
import { type TaskConfiguration, resolveTaskScenarios } from "./scenarios";

export interface CombatLogRequest {
  level: LevelDefinition;
  task: TaskDefinition;
  config: TaskConfiguration;
  scenarioId: string;
  simulationIndex: number;
  seedValue?: number;
}

/**
 * Строит детальный журнал боя (LDD v0.3.2) для duel-сценария задачи.
 * Для уровня 1 используется simIndex = 0 на preview seed уровня.
 */
export function buildCombatLog(request: CombatLogRequest): DetailedDuelResult {
  const { level, task, config, scenarioId, simulationIndex, seedValue } = request;
  const scenario = resolveTaskScenarios(task, config).find(
    (item) => item.scenarioId === scenarioId,
  );
  if (!scenario) {
    throw new Error(`Сценарий "${scenarioId}" не найден в задаче "${task.taskId}"`);
  }
  if (scenario.kind !== "duel") {
    throw new Error("Combat Log доступен только для сценариев типа duel");
  }
  return simulateDetailedDuel(scenario.a, scenario.b, {
    levelId: level.levelId,
    scenarioId,
    simulationIndex,
    seed: seedOf(seedValue ?? level.seed),
    rRange: [level.simulation.rRange[0], level.simulation.rRange[1]],
  });
}
