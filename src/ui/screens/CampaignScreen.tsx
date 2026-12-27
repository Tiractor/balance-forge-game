import { CHAPTER_TITLES, LEVELS, LEVEL_IDS } from "@/data/levels";
import { MAX_CAMPAIGN_STARS, clampStars, isLevelUnlocked } from "@/domain/evaluator/progression";
import type { LevelDefinition } from "@/schemas/level.schema";
import { Stars } from "../components/Stars";
import { useProgressStore } from "../state/progressStore";
import { useSettingsStore } from "../state/settingsStore";
import { useUiStore } from "../state/uiStore";
import { useWorkspaceStore } from "../state/workspaceStore";

const CHAPTERS = [1, 2, 3] as const;

export function CampaignScreen() {
  const player = useProgressStore((state) => state.player);
  const levels = useProgressStore((state) => state.levels);
  const reviewerMode = useSettingsStore((state) => state.reviewerMode);
  const navigate = useUiStore((state) => state.navigate);
  const openPurchaseModal = useUiStore((state) => state.openPurchaseModal);
  const openLevel = useWorkspaceStore((state) => state.openLevel);

  const starsByLevel: Record<string, 0 | 1 | 2 | 3> = {};
  for (const [levelId, progress] of Object.entries(levels)) {
    starsByLevel[levelId] = clampStars(progress.stars);
  }
  const campaignPercent = Math.min(100, Math.round((player.totalStars / MAX_CAMPAIGN_STARS) * 100));
  const completedLevels = LEVELS.filter((level) => (starsByLevel[level.levelId] ?? 0) >= 1).length;

  const open = async (level: LevelDefinition) => {
    if (!reviewerMode && !isLevelUnlocked(level.levelId, LEVEL_IDS, starsByLevel)) {
      return;
    }
    const paywalled = level.requiresFullVersion && !player.fullVersionUnlocked && !reviewerMode;
    if (paywalled) {
      openPurchaseModal(level.levelId);
      return;
    }
    await openLevel(level.levelId);
    navigate("level");
  };

  return (
    <div className="campaign-screen">
      <header className="screen-header">
        <div className="level-header__left">
          <button type="button" className="button button--ghost" onClick={() => navigate("home")}>
            ← Главная
          </button>
          <div>
            <h1>Кампания</h1>
            <p className="muted">
              Звёзд: {player.totalStars} / 30 · XP: {player.totalExperience} / 2000
            </p>
          </div>
        </div>
      </header>

      <section className="campaign-progress panel" aria-label="Прогресс кампании">
        <div className="campaign-progress__head">
          <span>
            Пройдено уровней: {completedLevels} / {LEVELS.length}
          </span>
          <span className="muted">
            {player.totalStars} / {MAX_CAMPAIGN_STARS} ★
          </span>
        </div>
        <div className="progress-track" aria-hidden="true">
          <span className="progress-track__fill" style={{ width: `${campaignPercent}%` }} />
        </div>
      </section>

      {CHAPTERS.map((chapter) => (
        <section key={chapter} className="chapter">
          <h2>{CHAPTER_TITLES[chapter]}</h2>
          <div className="level-grid">
            {LEVELS.filter((level) => level.chapterId === chapter).map((level, index) => {
              const order = LEVELS.findIndex((item) => item.levelId === level.levelId);
              const unlocked =
                reviewerMode || isLevelUnlocked(level.levelId, LEVEL_IDS, starsByLevel);
              const paywalled =
                level.requiresFullVersion && !player.fullVersionUnlocked && !reviewerMode;
              const stars = starsByLevel[level.levelId] ?? 0;
              const status = !unlocked
                ? "Закрыт"
                : paywalled
                  ? "Полная версия"
                  : stars > 0
                    ? "Пройден"
                    : "Доступен";
              const cardState = !unlocked
                ? "locked"
                : paywalled
                  ? "paywalled"
                  : stars >= 3
                    ? "perfect"
                    : stars > 0
                      ? "completed"
                      : "available";
              const statusChipClass =
                cardState === "completed" || cardState === "perfect"
                  ? "chip chip--gold"
                  : cardState === "available"
                    ? "chip chip--accent"
                    : cardState === "paywalled"
                      ? "chip chip--passive"
                      : "chip";
              return (
                <article
                  key={level.levelId}
                  className={`level-card level-card--${cardState} ${
                    unlocked ? "" : "level-card--locked"
                  }`}
                >
                  <header className="level-card__header">
                    <span className="level-card__number">{String(order + 1).padStart(2, "0")}</span>
                    <span className={statusChipClass}>{status}</span>
                  </header>
                  <h3>{level.title}</h3>
                  <p className="muted">
                    Глава {level.chapterId} · Уровень {chapter}.{index + 1}
                  </p>
                  <Stars stars={stars} />
                  <button
                    type="button"
                    className="button button--primary"
                    disabled={!unlocked}
                    onClick={() => void open(level)}
                  >
                    {!unlocked
                      ? "Сначала пройдите предыдущий"
                      : paywalled
                        ? "Разблокировать полную версию"
                        : stars > 0
                          ? "Переиграть"
                          : "Открыть"}
                  </button>
                </article>
              );
            })}
          </div>
        </section>
      ))}
    </div>
  );
}
