import { LEVELS, LEVEL_IDS } from "@/data/levels";
import {
  ACHIEVEMENTS,
  MAX_CAMPAIGN_STARS,
  MAX_CAMPAIGN_XP,
  type ProgressSnapshot,
  clampStars,
  isLevelUnlocked,
} from "@/domain/evaluator/progression";
import { useProgressStore } from "../state/progressStore";
import { useSettingsStore } from "../state/settingsStore";
import { useUiStore } from "../state/uiStore";
import { useWorkspaceStore } from "../state/workspaceStore";

export function HomeScreen() {
  const player = useProgressStore((state) => state.player);
  const levels = useProgressStore((state) => state.levels);
  const resetProgress = useProgressStore((state) => state.resetProgress);
  const reviewerMode = useSettingsStore((state) => state.reviewerMode);
  const navigate = useUiStore((state) => state.navigate);
  const openLevel = useWorkspaceStore((state) => state.openLevel);

  const starsByLevel: ProgressSnapshot["starsByLevel"] = {};
  for (const [levelId, progress] of Object.entries(levels)) {
    starsByLevel[levelId] = clampStars(progress.stars);
  }
  const nextLevel = LEVELS.find((level) => {
    const unlocked = reviewerMode || isLevelUnlocked(level.levelId, LEVEL_IDS, starsByLevel);
    const paywalled = level.requiresFullVersion && !player.fullVersionUnlocked && !reviewerMode;
    return unlocked && !paywalled && (starsByLevel[level.levelId] ?? 0) === 0;
  });
  const continueTarget = nextLevel ?? LEVELS[0];

  const onContinue = async () => {
    await openLevel(continueTarget.levelId);
    navigate("level");
  };

  const onNewGame = async () => {
    if (window.confirm("Начать новую игру? Текущий прогресс будет сброшен.")) {
      await resetProgress();
      navigate("campaign");
    }
  };

  return (
    <div className="home-screen">
      <header className="hero">
        <span className="chip">A Game About Game Balance</span>
        <h1>Balance Forge</h1>
        <p className="hero__subtitle">
          Образовательная puzzle/simulation игра: настраивайте характеристики, запускайте симуляции,
          анализируйте статистику и находите баланс игровых систем.
        </p>
      </header>

      <section className="home-stats" aria-label="Прогресс">
        <div className="metric-card metric-card--progress">
          <span className="metric-card__label">Звёзды кампании</span>
          <span className="metric-card__value">
            {player.totalStars} / {MAX_CAMPAIGN_STARS}
          </span>
          <div className="progress-track" aria-hidden="true">
            <span
              className="progress-track__fill"
              style={{
                width: `${Math.min(100, Math.round((player.totalStars / MAX_CAMPAIGN_STARS) * 100))}%`,
              }}
            />
          </div>
        </div>
        <div className="metric-card metric-card--progress">
          <span className="metric-card__label">Опыт</span>
          <span className="metric-card__value">
            {player.totalExperience} / {MAX_CAMPAIGN_XP} XP
          </span>
          <div className="progress-track" aria-hidden="true">
            <span
              className="progress-track__fill"
              style={{
                width: `${Math.min(100, Math.round((player.totalExperience / MAX_CAMPAIGN_XP) * 100))}%`,
              }}
            />
          </div>
        </div>
        <div className="metric-card metric-card--progress">
          <span className="metric-card__label">Достижения</span>
          <span className="metric-card__value">
            {player.achievements.length} / {ACHIEVEMENTS.length}
          </span>
          <div className="progress-track" aria-hidden="true">
            <span
              className="progress-track__fill"
              style={{
                width: `${Math.min(
                  100,
                  Math.round((player.achievements.length / ACHIEVEMENTS.length) * 100),
                )}%`,
              }}
            />
          </div>
        </div>
        <div className="metric-card">
          <span className="metric-card__label">Полная версия</span>
          <span className="metric-card__value">
            {player.fullVersionUnlocked || reviewerMode ? "активна" : "демо (3 уровня)"}
          </span>
        </div>
      </section>

      <div className="home-actions">
        <button
          type="button"
          className="button button--primary button--large"
          onClick={() => void onContinue()}
        >
          Продолжить: {continueTarget.title}
        </button>
        <button type="button" className="button button--large" onClick={() => navigate("campaign")}>
          Кампания
        </button>
        <button type="button" className="button button--large" onClick={() => void onNewGame()}>
          Новая игра
        </button>
      </div>

      <nav className="home-nav" aria-label="Разделы">
        <button type="button" className="button button--ghost" onClick={() => navigate("profile")}>
          Профиль
        </button>
        <button
          type="button"
          className="button button--ghost"
          onClick={() => navigate("achievements")}
        >
          Достижения ({player.achievements.length}/{ACHIEVEMENTS.length})
        </button>
        <button type="button" className="button button--ghost" onClick={() => navigate("settings")}>
          Настройки
        </button>
      </nav>
    </div>
  );
}
