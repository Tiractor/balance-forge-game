import { createAnalyticsEvent } from "@/domain/analytics/events";
import type { AnalyticsEvent, AnalyticsEventName } from "@/schemas/progress.schema";

export interface AnalyticsSink {
  track(event: AnalyticsEvent): void;
  flush(): Promise<void>;
}

const FLUSH_BATCH = 20;
const FLUSH_DELAY_MS = 1000;

type AnalyticsWriter = (events: readonly AnalyticsEvent[]) => Promise<void>;

async function defaultWriter(events: readonly AnalyticsEvent[]): Promise<void> {
  // Динамический импорт: Dexie/IndexedDB не загружаются в средах без браузера (unit-тесты).
  const repository = await import("@/data/repositories/analyticsRepository");
  await repository.appendAnalyticsEvents(events);
}

/**
 * Локальный приёмник аналитики: буфер в модуле + пакетная запись в Dexie.
 * Полный массив событий не хранится в Zustand (AGENTS §18).
 */
export class LocalAnalyticsSink implements AnalyticsSink {
  private buffer: AnalyticsEvent[] = [];
  private timer: ReturnType<typeof setTimeout> | null = null;
  private readonly writer: AnalyticsWriter;

  constructor(writer: AnalyticsWriter = defaultWriter) {
    this.writer = writer;
  }

  track(event: AnalyticsEvent): void {
    this.buffer.push(event);
    if (this.buffer.length >= FLUSH_BATCH) {
      void this.flush();
    } else if (this.timer === null) {
      this.timer = setTimeout(() => {
        this.timer = null;
        void this.flush();
      }, FLUSH_DELAY_MS);
    }
  }

  async flush(): Promise<void> {
    if (this.timer !== null) {
      clearTimeout(this.timer);
      this.timer = null;
    }
    if (this.buffer.length === 0) {
      return;
    }
    const batch = this.buffer;
    this.buffer = [];
    try {
      await this.writer(batch);
    } catch {
      // Аналитика не критична для игрового цикла: при ошибке записи пакет отбрасывается.
    }
  }

  pendingCount(): number {
    return this.buffer.length;
  }
}

export const analyticsSink: AnalyticsSink = new LocalAnalyticsSink();

export function trackEvent(
  name: AnalyticsEventName,
  payload: Record<string, unknown>,
  levelId?: string,
): void {
  analyticsSink.track(createAnalyticsEvent(name, payload, levelId));
}
