import { getLevelById } from "@/data/levels";
import { simulateDetailedDuel, simulateDuel } from "@/domain/combat/combat";
import { computeTaskCost, createInitialConfiguration } from "@/domain/evaluator/configuration";
import { buildCombatLog } from "@/domain/simulation/combat-log";
import { runLevelSimulation } from "@/domain/simulation/level-request";
import { resolveTaskScenarios } from "@/domain/simulation/scenarios";
import { seed } from "@/domain/types/brands";
import { describe, expect, it } from "vitest";

describe("v0.3: scenario-group и производная защита (уровень 3)", () => {
  it("DEF Medium = clamp(DEF Heavy − 15, 0, 60) и стоимость = |ΔDEF| / 5", () => {
    const level = getLevelById("level-03");
    const task = level.tasks[0];
    const config = createInitialConfiguration(level).main;
    expect(config["heavy-dummy"].defense).toBe(50);
    expect(config["medium-dummy"].defense).toBe(35);
    config["heavy-dummy"].defense = 25;
    expect(computeTaskCost(task, config)).toBe(5);
    const scenarios = resolveTaskScenarios(task, config);
    expect(scenarios.map((item) => item.scenarioId)).toEqual(["heavy", "medium"]);
    expect(scenarios[0].b.stats.defense).toBe(25);
    expect(scenarios[1].b.stats.defense).toBe(10);
  });
});

describe("v0.3: расширенный SimulationResult и Combat Log", () => {
  it("распределение TTK и урон по юнитам согласованы", () => {
    const level = getLevelById("level-02");
    const config = createInitialConfiguration(level);
    const results = runLevelSimulation(level, config, 200, seed(level.seed));
    const result = results.main.main.result;
    expect(result.ttkMin).toBeLessThanOrEqual(result.ttkMean);
    expect(result.ttkMean).toBeLessThanOrEqual(result.ttkMax);
    expect(result.ttkHistogram.reduce((sum, bin) => sum + bin.count, 0)).toBe(200);
    expect(result.averageDamageDealtByUnitId.player).toBeGreaterThan(0);
    expect(result.averageDamageReceivedByUnitId.dummy).toBeCloseTo(
      result.averageDamageDealtByUnitId.player,
      10,
    );
  });

  it("Combat Log (simIndex = 0) совпадает с исходом первой симуляции серии", () => {
    const level = getLevelById("level-01");
    const task = level.tasks[0];
    const config = createInitialConfiguration(level).main;
    const rRange: readonly [number, number] = [
      level.simulation.rRange[0],
      level.simulation.rRange[1],
    ];
    const log = simulateDetailedDuel(
      { id: "player", stats: config.player, passiveAbility: "none" },
      { id: "enemy", stats: config.enemy, passiveAbility: "none" },
      {
        levelId: level.levelId,
        scenarioId: "main",
        simulationIndex: 0,
        seed: seed(level.seed),
        rRange,
      },
    );
    expect(log.entries.length).toBeGreaterThan(0);
    const single = simulateDuel(
      { id: "player", stats: config.player, passiveAbility: "none" },
      { id: "enemy", stats: config.enemy, passiveAbility: "none" },
      {
        levelId: level.levelId,
        scenarioId: "main",
        simulations: 1,
        seed: seed(level.seed),
        rRange,
      },
    );
    const singleWinner = single.wins > 0 ? "a" : single.losses > 0 ? "b" : "draw";
    expect(log.winner).toBe(singleWinner);
    const viaHelper = buildCombatLog({
      level,
      task,
      config,
      scenarioId: "main",
      simulationIndex: 0,
    });
    expect(viaHelper.entries.length).toBe(log.entries.length);
  });
});
