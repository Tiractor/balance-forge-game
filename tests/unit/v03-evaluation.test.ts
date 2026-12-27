import { LocalAnalyticsSink } from "@/data/analytics/analytics-sink";
import { getLevelById } from "@/data/levels";
import { buildProgressExport, parseProgressImport } from "@/data/services/exportService";
import { configHash, createAnalyticsEvent } from "@/domain/analytics/events";
import { compareExperiments } from "@/domain/evaluator/comparison";
import { createInitialConfiguration } from "@/domain/evaluator/configuration";
import { evaluateLevel } from "@/domain/evaluator/evaluator";
import { buildRecommendations } from "@/domain/evaluator/recommendations";
import { runLevelSimulation } from "@/domain/simulation/level-request";
import { seed } from "@/domain/types/brands";
import type { ExperimentRecord } from "@/schemas/progress.schema";
import { describe, expect, it } from "vitest";

describe("v0.3: рекомендации, сравнение, импорт, аналитика", () => {
  it("рекомендации строятся по невыполненным условиям и содержат подсказки", () => {
    const level = getLevelById("level-01");
    const task = level.tasks[0];
    const config = createInitialConfiguration(level);
    const results = runLevelSimulation(
      level,
      config,
      level.simulation.evaluationCount,
      seed(level.simulation.evaluationSeed),
    );
    const evaluation = evaluateLevel(level, config, results);
    const recommendations = buildRecommendations(task, evaluation.tasks[0]);
    expect(recommendations.length).toBeGreaterThan(0);
    for (const recommendation of recommendations) {
      expect(recommendation.hint.length).toBeGreaterThan(10);
    }
  });

  it("сравнение экспериментов: различия и предупреждения для разных уровней", () => {
    const base: ExperimentRecord = {
      experimentId: "a",
      levelId: "level-01",
      taskId: "main",
      mode: "preview",
      initialConfiguration: {},
      modifiedConfiguration: {
        enemy: { hp: 100, attack: 19, defense: 8, speed: 8, armorPenetration: 0 },
      },
      results: {},
      metrics: { wr: 0.5, averageRounds: 7 },
      cost: 1,
      seed: 1,
      timestamp: 1,
    };
    const next: ExperimentRecord = {
      ...base,
      experimentId: "b",
      modifiedConfiguration: {
        enemy: { hp: 100, attack: 17, defense: 8, speed: 8, armorPenetration: 0 },
      },
      metrics: { wr: 0.6, averageRounds: 7 },
      cost: 3,
    };
    const comparison = compareExperiments(base, next);
    expect(comparison.comparable).toBe(true);
    expect(comparison.configurationDiffs).toHaveLength(1);
    expect(comparison.configurationDiffs[0].delta).toBe(-2);
    expect(comparison.metricDiffs).toHaveLength(1);
    expect(comparison.costDiff.delta).toBe(2);
    const otherLevel = compareExperiments(base, { ...next, levelId: "level-02" });
    expect(otherLevel.comparable).toBe(false);
    expect(otherLevel.warnings.length).toBeGreaterThan(0);
  });

  it("экспорт прогресса версии 2 и импорт старого формата v1", () => {
    const player = {
      id: "player" as const,
      totalExperience: 100,
      totalStars: 1,
      achievements: ["first-contract"],
      fullVersionUnlocked: false,
      updatedAt: 1,
    };
    const levels = {
      "level-01": {
        levelId: "level-01",
        stars: 1,
        attempts: 2,
        completed: true,
        humanVsMachineDone: false,
        updatedAt: 1,
      },
    };
    const exported = buildProgressExport(player, levels);
    expect(exported.version).toBe(2);
    const v1 = JSON.stringify({ ...exported, version: 1 });
    const imported = parseProgressImport(v1);
    expect(imported.player.totalStars).toBe(1);
    expect(imported.levels[0].levelId).toBe("level-01");
    expect(() => parseProgressImport("{bad")).toThrow();
  });

  it("аналитика: стабильный хеш конфигурации, sink буферизует и сбрасывает события", async () => {
    const level = getLevelById("level-01");
    const first = createInitialConfiguration(level);
    const second = createInitialConfiguration(level);
    expect(configHash(first)).toBe(configHash(second));
    second.main.enemy.attack = 17;
    expect(configHash(first)).not.toBe(configHash(second));

    const written: unknown[] = [];
    const sink = new LocalAnalyticsSink(async (events) => {
      written.push(...events);
    });
    sink.track(createAnalyticsEvent("level_started", { ok: true }, "level-01"));
    sink.track(createAnalyticsEvent("hint_used", { type: "tutorial" }, "level-01"));
    expect(sink.pendingCount()).toBe(2);
    await sink.flush();
    expect(sink.pendingCount()).toBe(0);
    expect(written).toHaveLength(2);
  });
});

describe("v0.3: уровень 9 — условия 1★ через сервисные метрики", () => {
  it("без GA и валидации 1★ недостижима, со всеми флагами — достижима", () => {
    const level = getLevelById("level-09");
    const config = createInitialConfiguration(level);
    const results = runLevelSimulation(
      level,
      config,
      level.simulation.evaluationCount,
      seed(level.simulation.evaluationSeed),
    );
    const withoutFlags = evaluateLevel(level, config, results, {});
    expect(withoutFlags.stars).toBe(0);
    const withFlags = evaluateLevel(level, config, results, {
      gaCompleted: true,
      manualValidated: true,
      gaValidated: true,
      solutionSelected: true,
    });
    expect(withFlags.stars).toBeGreaterThanOrEqual(1);
  });
});
