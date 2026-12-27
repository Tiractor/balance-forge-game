import {
  type LevelProgress,
  type PlayerProgress,
  levelProgressSchema,
  playerProgressSchema,
} from "@/schemas/progress.schema";
import { db } from "./db";

export function createDefaultPlayer(): PlayerProgress {
  return {
    id: "player",
    totalExperience: 0,
    totalStars: 0,
    achievements: [],
    achievementDates: {},
    fullVersionUnlocked: false,
    updatedAt: Date.now(),
  };
}

export async function loadPlayerProgress(): Promise<PlayerProgress> {
  const stored = await db.player.get("player");
  if (!stored) {
    return createDefaultPlayer();
  }
  const parsed = playerProgressSchema.safeParse(stored);
  return parsed.success ? parsed.data : createDefaultPlayer();
}

export async function savePlayerProgress(player: PlayerProgress): Promise<void> {
  await db.player.put(player);
}

export async function loadLevelProgresses(): Promise<Record<string, LevelProgress>> {
  const rows = await db.levels.toArray();
  const map: Record<string, LevelProgress> = {};
  for (const row of rows) {
    const parsed = levelProgressSchema.safeParse(row);
    if (parsed.success) {
      map[parsed.data.levelId] = parsed.data;
    }
  }
  return map;
}

export async function saveLevelProgress(progress: LevelProgress): Promise<void> {
  await db.levels.put(progress);
}

export async function resetAllProgress(): Promise<void> {
  await db.transaction("rw", db.player, db.levels, db.experiments, async () => {
    await db.player.clear();
    await db.levels.clear();
    await db.experiments.clear();
  });
}

const V02_MIGRATION_ID = "v0.2-migration";

/**
 * v0.3: одноразовая миграция прогресса кампании v0.2 (LDD v0.3.12, DECISIONS §7.1).
 * Старый прогресс сохраняется как архивная история, активная кампания начинается с чистой карты.
 */
export async function archiveV02ProgressIfNeeded(): Promise<void> {
  const marker = await db.archive.get(V02_MIGRATION_ID);
  if (marker) {
    return;
  }
  const [player, levelRows] = await Promise.all([db.player.get("player"), db.levels.toArray()]);
  const hasProgress =
    levelRows.some((row) => row.stars > 0 || row.attempts > 0 || row.completed) ||
    (player?.totalStars ?? 0) > 0 ||
    (player?.achievements.length ?? 0) > 0;
  if (hasProgress) {
    const payload = JSON.stringify({
      player,
      levels: levelRows,
      archivedAt: Date.now(),
    });
    await db.transaction("rw", db.archive, db.player, db.levels, async () => {
      await db.archive.put({ id: V02_MIGRATION_ID, payload, archivedAt: Date.now() });
      await db.player.clear();
      await db.levels.clear();
    });
  } else {
    await db.archive.put({
      id: V02_MIGRATION_ID,
      payload: JSON.stringify({ archived: false, archivedAt: Date.now() }),
      archivedAt: Date.now(),
    });
  }
}

/** v0.3: сохранение состояния фаз/диагностики/распределения без изменения звёзд. */
export async function saveLevelRuntimeProgress(
  current: LevelProgress | undefined,
  levelId: string,
  patch: Partial<LevelProgress>,
): Promise<LevelProgress> {
  const base: LevelProgress = current ?? {
    levelId,
    stars: 0,
    attempts: 0,
    completed: false,
    humanVsMachineDone: false,
    updatedAt: Date.now(),
  };
  const updated: LevelProgress = {
    ...base,
    ...patch,
    levelId,
    updatedAt: Date.now(),
  };
  await db.levels.put(updated);
  return updated;
}
