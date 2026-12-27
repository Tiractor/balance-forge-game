import { ACHIEVEMENTS } from "@/domain/evaluator/progression";
import { AchievementIcon } from "../components/AchievementIcon";
import { useProgressStore } from "../state/progressStore";
import { useUiStore } from "../state/uiStore";

function formatDate(timestamp: number): string {
  return new Date(timestamp).toLocaleDateString("ru-RU", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
}

export function AchievementsScreen() {
  const unlocked = useProgressStore((state) => state.player.achievements);
  const achievementDates = useProgressStore((state) => state.player.achievementDates);
  const navigate = useUiStore((state) => state.navigate);
  const unlockedSet = new Set(unlocked);
  const percent = Math.round((unlocked.length / ACHIEVEMENTS.length) * 100);

  return (
    <div className="achievements-screen">
      <header className="screen-header level-header">
        <div className="level-header__left">
          <button type="button" className="button button--ghost" onClick={() => navigate("home")}>
            ← Главная
          </button>
          <div>
            <h1>Коллекция достижений</h1>
            <p className="muted">
              Открыто {unlocked.length} из {ACHIEVEMENTS.length}
            </p>
          </div>
        </div>
      </header>

      <section className="achievements-overview panel" aria-label="Прогресс коллекции">
        <div className="achievements-overview__head">
          <div>
            <strong>Прогресс коллекции</strong>
            <p className="muted">
              Получайте эмблемы за прохождение уровней, идеальный баланс и работу с бюджетом.
            </p>
          </div>
          <span className="chip chip--gold">
            {unlocked.length} / {ACHIEVEMENTS.length}
          </span>
        </div>
        <div className="progress-track" aria-hidden="true">
          <span className="progress-track__fill" style={{ width: `${percent}%` }} />
        </div>
      </section>

      <div className="achievement-grid">
        {ACHIEVEMENTS.map((achievement) => {
          const isUnlocked = unlockedSet.has(achievement.id);
          const date = achievementDates?.[achievement.id];
          return (
            <article
              key={achievement.id}
              className={`achievement-card ${
                isUnlocked ? "achievement-card--unlocked" : "achievement-card--locked"
              }`}
            >
              <div className="achievement-card__emblem-wrap">
                <AchievementIcon
                  icon={achievement.icon}
                  size={58}
                  locked={!isUnlocked}
                  className="achievement-card__emblem"
                />
                {!isUnlocked && (
                  <svg
                    className="achievement-card__lock"
                    viewBox="0 0 24 24"
                    width="18"
                    height="18"
                    aria-hidden="true"
                  >
                    <rect x="5" y="10" width="14" height="10" rx="2" />
                    <path
                      d="M8 10V7a4 4 0 018 0v3"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                    />
                  </svg>
                )}
              </div>
              <div className="achievement-card__body">
                <header>
                  <h3>{achievement.title}</h3>
                  <span className={`chip ${isUnlocked ? "chip--gold" : ""}`}>
                    {isUnlocked ? "получено" : "не получено"}
                  </span>
                </header>
                <p className="muted">{achievement.description}</p>
                <div className="achievement-card__meta">
                  {isUnlocked ? (
                    <>
                      <span className="achievement-card__reward">{achievement.rewardLabel}</span>
                      {date ? (
                        <span className="muted">Получено: {formatDate(date)}</span>
                      ) : (
                        <span className="muted">Дата получения не зафиксирована</span>
                      )}
                    </>
                  ) : (
                    <span className="muted">Условие ещё не выполнено</span>
                  )}
                </div>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}
