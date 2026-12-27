import type { LevelConfiguration } from "@/domain/evaluator/configuration";
import { hashKey } from "@/domain/prng/random-provider";
import type { AnalyticsEvent, AnalyticsEventName } from "@/schemas/progress.schema";

let eventCounter = 0;

/** Создаёт локальное событие аналитики (без персональных данных, LDD v0.3.12). */
export function createAnalyticsEvent(
  name: AnalyticsEventName,
  payload: Record<string, unknown>,
  levelId?: string,
  timestamp = Date.now(),
): AnalyticsEvent {
  eventCounter += 1;
  const event: AnalyticsEvent = {
    eventId: `evt-${timestamp}-${eventCounter}`,
    name,
    timestamp,
    payload,
  };
  if (levelId !== undefined) {
    event.levelId = levelId;
  }
  return event;
}

function sortDeep(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(sortDeep);
  }
  if (value !== null && typeof value === "object") {
    const result: Record<string, unknown> = {};
    for (const key of Object.keys(value as Record<string, unknown>).sort()) {
      result[key] = sortDeep((value as Record<string, unknown>)[key]);
    }
    return result;
  }
  return value;
}

/** Каноническая строка JSON с отсортированными ключами (для хеша конфигурации). */
export function stableStringify(value: unknown): string {
  return JSON.stringify(sortDeep(value));
}

/** Короткий хеш конфигурации для дедупликации patch_plan_created. */
export function configHash(configuration: LevelConfiguration): string {
  return hashKey(stableStringify(configuration)).toString(16).padStart(8, "0");
}
