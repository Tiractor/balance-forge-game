import type { LevelDefinition } from "@/schemas/level.schema";
import { levelSchema } from "@/schemas/level.schema";
import level01 from "./level-01.json";
import level02 from "./level-02.json";
import level03 from "./level-03.json";
import level04 from "./level-04.json";
import level05 from "./level-05.json";
import level06 from "./level-06.json";
import level07 from "./level-07.json";
import level08 from "./level-08.json";
import level09 from "./level-09.json";
import level10 from "./level-10.json";

const RAW_LEVELS: unknown[] = [
  level01,
  level02,
  level03,
  level04,
  level05,
  level06,
  level07,
  level08,
  level09,
  level10,
];

/** Все 10 уровней кампании, провалидированные Zod-схемой. */
export const LEVELS: readonly LevelDefinition[] = RAW_LEVELS.map((raw, index) => {
  const parsed = levelSchema.safeParse(raw);
  if (!parsed.success) {
    const details = parsed.error.issues
      .map((issue) => `${issue.path.join(".")}: ${issue.message}`)
      .join("; ");
    throw new Error(`Некорректный JSON уровня #${index + 1}: ${details}`);
  }
  return parsed.data;
});

export const LEVEL_IDS: readonly string[] = LEVELS.map((level) => level.levelId);

export function getLevelById(levelId: string): LevelDefinition {
  const level = LEVELS.find((item) => item.levelId === levelId);
  if (!level) {
    throw new Error(`Уровень "${levelId}" не найден`);
  }
  return level;
}

export function getNextLevel(levelId: string): LevelDefinition | undefined {
  const index = LEVELS.findIndex((item) => item.levelId === levelId);
  if (index < 0 || index + 1 >= LEVELS.length) {
    return undefined;
  }
  return LEVELS[index + 1];
}

export const CHAPTER_TITLES: Record<number, string> = {
  1: "Глава I. Основы балансировки",
  2: "Глава II. Сложные игровые системы",
  3: "Глава III. Профессиональная балансировка",
};
