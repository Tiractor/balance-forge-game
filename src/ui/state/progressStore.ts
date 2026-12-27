import { trackEvent } from "@/data/analytics/analytics-sink";
import { LEVEL_IDS } from "@/data/levels";
import {
  archiveV02ProgressIfNeeded,
  createDefaultPlayer,
  loadLevelProgresses,
  loadPlayerProgress,
  resetAllProgress as resetProgressDb,
  saveLevelProgress,
  saveLevelRuntimeProgress,
  savePlayerProgress,
} from "@/data/repositories/progressRepository";
import type { LevelEvaluation, StarCount } from "@/domain/evaluator/evaluator";
import {
  applyAchievementUnlocks,
  bestStars,
  clampStars,
  computeAchievements,
  totalStars,
  xpForNewStars,
} from "@/domain/evaluator/progression";
import type { LevelProgress, PlayerProgress } from "@/schemas/progress.schema";
import { create } from "zustand";

export interface AchievementNotification {
  achievementId: string;
  unlockedAt: number;
}

export interface CompletionOutcome {
  evaluation: LevelEvaluation;
  previousStars: StarCount;
  newStars: StarCount;
  xpGain: number;
  newAchievements: string[];
}

export interface ApplyCompletionOptions {
  humanVsMachine?: boolean;
  /** v0.3: длительность прохождения уровня для события level_completed. */
  durationMs?: number;
}

interface ProgressState {
  loaded: boolean;
  player: PlayerProgress;
  levels: Record<string, LevelProgress>;
  /** Очередь визуальных уведомлений о новых достижениях (только за текущую сессию). */
  achievementNotifications: AchievementNotification[];
  load: () => Promise<void>;
  unlockFullVersion: () => Promise<void>;
  applyCompletion: (
    levelId: string,
    evaluation: LevelEvaluation,
    options?: ApplyCompletionOptions,
  ) => Promise<CompletionOutcome>;
  saveRuntime: (levelId: string, patch: Partial<LevelProgress>) => Promise<void>;
  importProgress: (player: PlayerProgress, levels: LevelProgress[]) => Promise<void>;
  resetProgress: () => Promise<void>;
  dismissAchievementNotification: (achievementId: string) => void;
}

function buildStarsByLevel(levels: Record<string, LevelProgress>): Record<string, StarCount> {
  const starsByLevel: Record<string, StarCount> = {};
  for (const [id, progress] of Object.entries(levels)) {
    starsByLevel[id] = clampStars(progress.stars);
  }
  return starsByLevel;
}

function anyHumanVsMachineDone(levels: Record<string, LevelProgress>): boolean {
  return Object.values(levels).some((progress) => Boolean(progress.humanVsMachineDone));
}

export const useProgressStore = create<ProgressState>((set, get) => ({
  loaded: false,
  player: createDefaultPlayer(),
  levels: {},
  achievementNotifications: [],

  async load() {
    try {
      await archiveV02ProgressIfNeeded();
      const [loadedPlayer, levels] = await Promise.all([
        loadPlayerProgress(),
        loadLevelProgresses(),
      ]);
      // Совместимость со старыми сохранениями: досчитываем достижения, появившиеся в новых версиях.
      const computed = computeAchievements({
        starsByLevel: buildStarsByLevel(levels),
        humanVsMachineDone: anyHumanVsMachineDone(levels),
        levelIds: LEVEL_IDS,
      });
      let player = loadedPlayer;
      const missing = computed.filter(
        (achievementId) => !loadedPlayer.achievements.includes(achievementId),
      );
      if (missing.length > 0) {
        // Дату получения для старых сохранений достоверно определить нельзя — не подставляем её.
        player = {
          ...loadedPlayer,
          achievements: [...loadedPlayer.achievements, ...missing],
          updatedAt: Date.now(),
        };
        try {
          await savePlayerProgress(player);
        } catch {
          // Если записать не удалось, прогресс всё равно доступен в памяти.
        }
      }
      set({ player, levels, loaded: true });
    } catch {
      set({ loaded: true });
    }
  },

  async unlockFullVersion() {
    const player: PlayerProgress = {
      ...get().player,
      fullVersionUnlocked: true,
      updatedAt: Date.now(),
    };
    await savePlayerProgress(player);
    set({ player });
  },

  async applyCompletion(levelId, evaluation, options) {
    const previous = get().levels[levelId];
    const previousStars = clampStars(previous?.stars ?? 0);
    const newStars = bestStars(previousStars, evaluation.stars);
    const xpGain = xpForNewStars(previousStars, newStars);
    const taskStars: Record<string, number> = { ...(previous?.taskStars ?? {}) };
    for (const task of evaluation.tasks) {
      taskStars[task.taskId] = Math.max(taskStars[task.taskId] ?? 0, task.stars);
    }
    const updated: LevelProgress = {
      ...(previous ?? {}),
      levelId,
      stars: newStars,
      attempts: (previous?.attempts ?? 0) + 1,
      completed: newStars >= 1,
      humanVsMachineDone: Boolean(previous?.humanVsMachineDone) || Boolean(options?.humanVsMachine),
      taskStars,
      updatedAt: Date.now(),
    };
    const levels = { ...get().levels, [levelId]: updated };
    const starsByLevel = buildStarsByLevel(levels);
    const computedAchievements = computeAchievements({
      starsByLevel,
      humanVsMachineDone: anyHumanVsMachineDone(levels),
      levelIds: LEVEL_IDS,
    });
    const currentPlayer = get().player;
    const unlockedAt = Date.now();
    const mergedAchievements = applyAchievementUnlocks(
      currentPlayer.achievements,
      currentPlayer.achievementDates,
      computedAchievements,
      unlockedAt,
    );
    const newAchievements = mergedAchievements.newlyUnlocked;
    const player: PlayerProgress = {
      ...currentPlayer,
      totalExperience: currentPlayer.totalExperience + xpGain,
      totalStars: totalStars(starsByLevel),
      achievements: mergedAchievements.achievements,
      achievementDates: mergedAchievements.achievementDates,
      updatedAt: unlockedAt,
    };
    await saveLevelProgress(updated);
    await savePlayerProgress(player);
    set({
      levels,
      player,
      achievementNotifications:
        newAchievements.length > 0
          ? [
              ...get().achievementNotifications,
              ...newAchievements.map((achievementId) => ({ achievementId, unlockedAt })),
            ]
          : get().achievementNotifications,
    });
    if (newStars >= 1) {
      trackEvent(
        "level_completed",
        {
          stars: newStars,
          previousStars,
          xpGain,
          durationMs: options?.durationMs ?? null,
        },
        levelId,
      );
    }
    return { evaluation, previousStars, newStars, xpGain, newAchievements };
  },

  async saveRuntime(levelId, patch) {
    const previous = get().levels[levelId];
    try {
      const updated = await saveLevelRuntimeProgress(previous, levelId, patch);
      set({ levels: { ...get().levels, [levelId]: updated } });
    } catch {
      // Сохранение состояния фаз не критично для игрового цикла.
    }
  },

  async importProgress(player, levelList) {
    await savePlayerProgress(player);
    const levels: Record<string, LevelProgress> = {};
    for (const item of levelList) {
      await saveLevelProgress(item);
      levels[item.levelId] = item;
    }
    set({ player, levels, achievementNotifications: [] });
  },

  async resetProgress() {
    await resetProgressDb();
    set({ player: createDefaultPlayer(), levels: {}, achievementNotifications: [] });
  },

  dismissAchievementNotification(achievementId) {
    set({
      achievementNotifications: get().achievementNotifications.filter(
        (notification) => notification.achievementId !== achievementId,
      ),
    });
  },
}));
