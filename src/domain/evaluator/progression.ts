import type { StarCount } from "./evaluator";

export const MAX_STARS_PER_LEVEL = 3;
export const TOTAL_LEVELS = 10;
export const MAX_CAMPAIGN_STARS = TOTAL_LEVELS * MAX_STARS_PER_LEVEL;
export const XP_PER_STAR = 50;
export const MAX_CAMPAIGN_XP = 2000;

/**
 * Опыт за звёзды уровня (LDD v0.1 §5.2):
 * завершение 100 XP, вторая звезда +50, третья +50 => 50 + 50·stars.
 */
export function xpForStars(stars: StarCount): number {
  return stars === 0 ? 0 : XP_PER_STAR + stars * XP_PER_STAR;
}

/** XP начисляется только за ранее не полученные звёзды (GDD §7.2, LDD §5.3). */
export function xpForNewStars(previousStars: StarCount, newStars: StarCount): number {
  return Math.max(0, xpForStars(newStars) - xpForStars(previousStars));
}

export function bestStars(previous: StarCount, next: StarCount): StarCount {
  return previous >= next ? previous : next;
}

export type AchievementIconId =
  | "contract"
  | "star"
  | "balance"
  | "budget"
  | "analysis"
  | "versus"
  | "crown";

export interface AchievementDefinition {
  id: string;
  title: string;
  description: string;
  icon: AchievementIconId;
  /** Видимая награда за достижение (не влияет на XP и правила звёзд). */
  rewardLabel: string;
}

/** Порог достижения «Коллекционер»: суммарно звёзд кампании. */
export const STAR_COLLECTOR_THRESHOLD = 15;

export const ACHIEVEMENTS: readonly AchievementDefinition[] = [
  {
    id: "first-contract",
    title: "First Contract",
    description: "Завершить первое задание",
    icon: "contract",
    rewardLabel: "Эмблема «Первый контракт»",
  },
  {
    id: "star-collector",
    title: "Star Collector",
    description: `Собрать ${STAR_COLLECTOR_THRESHOLD} звёзд кампании`,
    icon: "star",
    rewardLabel: "Эмблема «Коллекционер»",
  },
  {
    id: "perfect-balance",
    title: "Perfect Balance",
    description: "Получить три звезды на любом уровне",
    icon: "balance",
    rewardLabel: "Эмблема «Идеальный баланс»",
  },
  {
    id: "budget-strategist",
    title: "Budget Strategist",
    description: "Пройти уровень с бюджетным ограничением (уровень 4 или 8)",
    icon: "budget",
    rewardLabel: "Эмблема «Стратег»",
  },
  {
    id: "statistical-mind",
    title: "Statistical Mind",
    description: "Пройти седьмой уровень",
    icon: "analysis",
    rewardLabel: "Эмблема «Аналитик»",
  },
  {
    id: "human-vs-machine",
    title: "Human vs Machine",
    description: "Завершить сравнение ручной и автоматической балансировки",
    icon: "versus",
    rewardLabel: "Эмблема «Человек против машины»",
  },
  {
    id: "master-balancer",
    title: "Master Balancer",
    description: "Завершить всю кампанию",
    icon: "crown",
    rewardLabel: "Эмблема «Мастер баланса»",
  },
] as const;

export function getAchievement(id: string): AchievementDefinition | undefined {
  return ACHIEVEMENTS.find((achievement) => achievement.id === id);
}

export interface ProgressSnapshot {
  /** Звёзды по уровням: levelId -> 0..3. */
  starsByLevel: Record<string, StarCount>;
  /** Уровень 9: сохранены результаты и ручного, и автоматического подхода. */
  humanVsMachineDone: boolean;
  /** Упорядоченный список всех уровней кампании. */
  levelIds: readonly string[];
}

/** Определяет, какие достижения должны быть открыты исходя из снимка прогресса. */
export function computeAchievements(snapshot: ProgressSnapshot): string[] {
  const unlocked: string[] = [];
  const stars = snapshot.starsByLevel;
  if ((stars["level-01"] ?? 0) >= 1) {
    unlocked.push("first-contract");
  }
  if (totalStars(stars) >= STAR_COLLECTOR_THRESHOLD) {
    unlocked.push("star-collector");
  }
  if (Object.values(stars).some((value) => value === 3)) {
    unlocked.push("perfect-balance");
  }
  if ((stars["level-04"] ?? 0) >= 1 || (stars["level-08"] ?? 0) >= 1) {
    unlocked.push("budget-strategist");
  }
  if ((stars["level-07"] ?? 0) >= 1) {
    unlocked.push("statistical-mind");
  }
  if (snapshot.humanVsMachineDone) {
    unlocked.push("human-vs-machine");
  }
  if (
    snapshot.levelIds.length > 0 &&
    snapshot.levelIds.every((levelId) => (stars[levelId] ?? 0) >= 1)
  ) {
    unlocked.push("master-balancer");
  }
  return unlocked;
}

export interface AchievementUnlockResult {
  achievements: string[];
  achievementDates: Record<string, number>;
  newlyUnlocked: string[];
}

/**
 * Добавляет только новые достижения и фиксирует дату первого получения.
 * Уже открытые достижения не начисляются повторно и сохраняют исходную дату.
 */
export function applyAchievementUnlocks(
  existing: readonly string[],
  existingDates: Readonly<Record<string, number>> | undefined,
  computed: readonly string[],
  timestamp: number,
): AchievementUnlockResult {
  const achievements = [...existing];
  const achievementDates: Record<string, number> = { ...(existingDates ?? {}) };
  const newlyUnlocked: string[] = [];
  for (const achievementId of computed) {
    if (!achievements.includes(achievementId)) {
      achievements.push(achievementId);
      newlyUnlocked.push(achievementId);
      achievementDates[achievementId] = timestamp;
    }
  }
  return { achievements, achievementDates, newlyUnlocked };
}

/** Линейная разблокировка: следующий уровень открывается после предыдущего (≥1 звезды). */
export function isLevelUnlocked(
  levelId: string,
  orderedIds: readonly string[],
  starsByLevel: Record<string, StarCount>,
): boolean {
  const index = orderedIds.indexOf(levelId);
  if (index <= 0) {
    return index === 0;
  }
  const previousId = orderedIds[index - 1];
  return (starsByLevel[previousId] ?? 0) >= 1;
}

export function totalStars(starsByLevel: Record<string, StarCount>): number {
  let sum = 0;
  for (const value of Object.values(starsByLevel)) {
    sum += value;
  }
  return sum;
}

/** Приводит число звёзд к допустимому StarCount (Zod уже ограничивает 0..3). */
export function clampStars(value: number): StarCount {
  if (value <= 0) {
    return 0;
  }
  if (value === 1) {
    return 1;
  }
  if (value === 2) {
    return 2;
  }
  return 3;
}
