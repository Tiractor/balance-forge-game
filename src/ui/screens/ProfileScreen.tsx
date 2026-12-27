import { LEVELS } from "@/data/levels";
import {
  ACHIEVEMENTS,
  MAX_CAMPAIGN_STARS,
  MAX_CAMPAIGN_XP,
  clampStars,
} from "@/domain/evaluator/progression";
import { Stars } from "../components/Stars";
import { useProgressStore } from "../state/progressStore";
import { useUiStore } from "../state/uiStore";

export function ProfileScreen() {
  const player = useProgressStore((state) => state.player);
  const levels = useProgressStore((state) => state.levels);
  const navigate = useUiStore((state) => state.navigate);

  const completed = LEVELS.filter((level) => (levels[level.levelId]?.stars ?? 0) > 0);

  return (
    <div className="profile-screen">
      <header className="screen-header level-header">
        <div className="level-header__left">
          <button type="button" className="button button--ghost" onClick={() => navigate("home")}>
            ← Главная
          </button>
          <div>
            <h1>Профиль специалиста по балансу</h1>
            <p className="muted">Локальный прогресс (IndexedDB)</p>
          </div>
        </div>
        <button type="button" className="button" onClick={() => navigate("achievements")}>
          Коллекция достижений
        </button>
      </header>

      <section className="home-stats">
        <div className="metric-card metric-card--progress">
          <span className="metric-card__label">Звёзды</span>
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
                width: `${Math.min(
                  100,
                  Math.round((player.totalExperience / MAX_CAMPAIGN_XP) * 100),
                )}%`,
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
      </section>

      <section className="panel">
        <header className="panel__header">
          <h2>История завершённых заданий</h2>
        </header>
        {completed.length === 0 ? (
          <p className="muted">Пока ни один уровень не завершён — начните с «First Assignment».</p>
        ) : (
          <table className="changes-table">
            <thead>
              <tr>
                <th>Уровень</th>
                <th>Звёзды</th>
                <th>Попыток</th>
                <th>Human vs Machine</th>
              </tr>
            </thead>
            <tbody>
              {completed.map((level) => {
                const progress = levels[level.levelId];
                return (
                  <tr key={level.levelId}>
                    <td>
                      {level.levelId} · {level.title}
                    </td>
                    <td>
                      <Stars stars={clampStars(progress?.stars ?? 0)} />
                    </td>
                    <td>{progress?.attempts ?? 0}</td>
                    <td>{progress?.humanVsMachineDone ? "да" : "—"}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </section>
    </div>
  );
}
