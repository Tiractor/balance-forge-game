import type { AnalyticsEvent } from "@/schemas/progress.schema";
import { db } from "./db";

/** Лимит локальной истории событий (FIFO, LDD v0.3.12). */
export const ANALYTICS_LIMIT = 5000;

export async function appendAnalyticsEvents(events: readonly AnalyticsEvent[]): Promise<void> {
  if (events.length === 0) return;
  await db.analyticsEvents.bulkPut(events.map((event) => ({ ...event })));
  const count = await db.analyticsEvents.count();
  if (count > ANALYTICS_LIMIT) {
    const excess = count - ANALYTICS_LIMIT;
    const keys = await db.analyticsEvents.orderBy("timestamp").limit(excess).primaryKeys();
    await db.analyticsEvents.bulkDelete(keys);
  }
}

export async function listAnalyticsEvents(): Promise<AnalyticsEvent[]> {
  return db.analyticsEvents.orderBy("timestamp").toArray();
}

export async function clearAnalyticsEvents(): Promise<void> {
  await db.analyticsEvents.clear();
}
