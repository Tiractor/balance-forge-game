import { evaluateCheck } from "@/domain/evaluator/checks";
import type { StarCount } from "@/domain/evaluator/evaluator";
import {
  ACHIEVEMENTS,
  STAR_COLLECTOR_THRESHOLD,
  applyAchievementUnlocks,
  computeAchievements,
  getAchievement,
} from "@/domain/evaluator/progression";
import { fraction } from "@/domain/types/brands";
import { playerProgressSchema } from "@/schemas/progress.schema";
import { describe, expect, it } from "vitest";

describe("достижения v0.4", () => {
  it("набор содержит 7 уникальных достижений с эмблемами и наградой", () => {
    expect(ACHIEVEMENTS).toHaveLength(7);
    expect(new Set(ACHIEVEMENTS.map((item) => item.id)).size).toBe(7);
    expect(new Set(ACHIEVEMENTS.map((item) => item.icon)).size).toBe(7);
    for (const achievement of ACHIEVEMENTS) {
      expect(achievement.title.length).toBeGreaterThan(0);
      expect(achievement.description.length).toBeGreaterThan(0);
      expect(achievement.rewardLabel.length).toBeGreaterThan(0);
      expect(getAchievement(achievement.id)).toEqual(achievement);
    }
  });

  it("Star Collector открывается при достижении порога звёзд", () => {
    const below: Record<string, StarCount> = { "level-01": 3, "level-02": 3, "level-03": 3 };
    expect(
      computeAchievements({
        starsByLevel: below,
        humanVsMachineDone: false,
        levelIds: ["level-01", "level-02", "level-03"],
      }),
    ).not.toContain("star-collector");

    const enough: Record<string, StarCount> = { ...below };
    enough["level-04"] = 3;
    enough["level-05"] = 3;
    expect(STAR_COLLECTOR_THRESHOLD).toBe(15);
    expect(
      computeAchievements({
        starsByLevel: enough,
        humanVsMachineDone: false,
        levelIds: ["level-01", "level-02", "level-03", "level-04", "level-05"],
      }),
    ).toContain("star-collector");
  });

  it("Budget Strategist открывается за уровень с бюджетным ограничением", () => {
    const base = { humanVsMachineDone: false, levelIds: ["level-04"] };
    expect(computeAchievements({ ...base, starsByLevel: { "level-03": 3 } })).not.toContain(
      "budget-strategist",
    );
    expect(computeAchievements({ ...base, starsByLevel: { "level-04": 1 } })).toContain(
      "budget-strategist",
    );
    expect(
      computeAchievements({
        humanVsMachineDone: false,
        levelIds: ["level-08"],
        starsByLevel: { "level-08": 2 },
      }),
    ).toContain("budget-strategist");
  });

  it("Master Balancer открывается после прохождения всех уровней", () => {
    const levelIds = ["level-01", "level-02", "level-03", "level-04"];
    const notAll: Record<string, StarCount> = {
      "level-01": 1,
      "level-02": 1,
      "level-03": 1,
      "level-04": 0,
    };
    expect(
      computeAchievements({ starsByLevel: notAll, humanVsMachineDone: false, levelIds }),
    ).not.toContain("master-balancer");
    expect(
      computeAchievements({
        starsByLevel: { "level-01": 1, "level-02": 1, "level-03": 1, "level-04": 1 },
        humanVsMachineDone: false,
        levelIds,
      }),
    ).toContain("master-balancer");
  });

  it("повторное открытие не дублирует достижение и не меняет дату", () => {
    const first = applyAchievementUnlocks(
      [],
      undefined,
      ["first-contract", "perfect-balance"],
      1000,
    );
    expect(first.newlyUnlocked).toEqual(["first-contract", "perfect-balance"]);
    expect(first.achievementDates).toEqual({ "first-contract": 1000, "perfect-balance": 1000 });

    const second = applyAchievementUnlocks(
      first.achievements,
      first.achievementDates,
      ["first-contract", "perfect-balance", "star-collector", "star-collector"],
      2000,
    );
    expect(second.newlyUnlocked).toEqual(["star-collector"]);
    expect(second.achievements).toEqual(["first-contract", "perfect-balance", "star-collector"]);
    expect(second.achievementDates["first-contract"]).toBe(1000);
    expect(second.achievementDates["star-collector"]).toBe(2000);

    const third = applyAchievementUnlocks(
      second.achievements,
      second.achievementDates,
      ["first-contract", "perfect-balance", "star-collector"],
      3000,
    );
    expect(third.newlyUnlocked).toEqual([]);
    expect(third.achievements).toEqual(second.achievements);
    expect(third.achievementDates).toEqual(second.achievementDates);
  });

  it("старое сохранение без achievementDates проходит валидацию", () => {
    const oldSave = {
      id: "player" as const,
      totalExperience: 100,
      totalStars: 1,
      achievements: ["first-contract"],
      fullVersionUnlocked: false,
      updatedAt: 1,
    };
    const parsed = playerProgressSchema.safeParse(oldSave);
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.achievementDates).toBeUndefined();
    }
  });

  it("проверки получают визуальные метаданные, не меняя результат", () => {
    const result = evaluateCheck(
      { type: "range", metric: "wr", min: 0.55, max: 0.65, label: "Win Rate 55–65%" },
      {
        metrics: { wr: 0.6 },
        config: {
          enemy: {
            hp: 100,
            attack: 17,
            defense: 8,
            speed: 8,
            armorPenetration: fraction(0),
          },
        },
        cost: 2,
        patchSlots: 1,
        references: {},
      },
    );
    expect(result.passed).toBe(true);
    expect(result.visual).toMatchObject({
      kind: "range",
      unit: "fraction",
      value: 0.6,
      min: 0.55,
      max: 0.65,
      scaleMax: 1,
    });
  });
});
