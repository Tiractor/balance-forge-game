import type {
  AnalyticsEvent,
  ExperimentRecord,
  LevelProgress,
  PlayerProgress,
} from "@/schemas/progress.schema";
import Dexie, { type Table } from "dexie";

/** Локальная база IndexedDB (Dexie): прогресс, история экспериментов, аналитика. */
export class BalanceForgeDatabase extends Dexie {
  levels!: Table<LevelProgress, string>;
  player!: Table<PlayerProgress, string>;
  experiments!: Table<ExperimentRecord, string>;
  analyticsEvents!: Table<AnalyticsEvent, string>;
  /** Архив прогресса кампании v0.2 (LDD v0.3.12): не смешивается с активной кампанией v0.3. */
  archive!: Table<{ id: string; payload: string; archivedAt: number }, string>;

  constructor() {
    super("balance-forge");
    this.version(1).stores({
      levels: "levelId",
      player: "id",
      experiments: "experimentId, levelId, timestamp",
    });
    // v0.3: неразрушающая миграция — добавляются таблицы аналитики и архива.
    this.version(2).stores({
      levels: "levelId",
      player: "id",
      experiments: "experimentId, levelId, timestamp",
      analyticsEvents: "eventId, timestamp, name, levelId",
      archive: "id",
    });
  }
}

export const db = new BalanceForgeDatabase();
