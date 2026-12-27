import { LEVELS } from "@/data/levels";
import { ACHIEVEMENTS, MAX_CAMPAIGN_STARS, clampStars } from "@/domain/evaluator/progression";
import { Stars } from "../components/Stars";
import { useProgressStore } from "../state/progressStore";
import { useUiStore } from "../state/uiStore";

/** v0.3: финальный экран кампании после успешного выпуска уровня 10 (≥ 1★). */
export function FinaleScreen() {
  const levels = useProgressStore((state) => state.levels);
  const player = useProgressStore((state) => state.player);
  const navigate = useUiStore((state) => state.navigate);

  let totalStars = 0;
  for (const level of LEVELS) {
    totalStars += clampStars(levels[level.levelId]?.stars ?? 0);
  }
  const masterBalancer = player.achievements.includes("master-balancer");

  return (
    <div className="finale-screen">
      <header className="hero">
        <span className="chip chip--gold">Кампания Balance Forge завершена</span>
        <h1>Контракт выполнен</h1>
        <p className="hero__subtitle">
          Финальное обновление PvE-системы выпущено: девять противостояний сведены в единую
          сбалансированную систему. Вы прошли путь от первой правки ATK до финального контракта.
        </p>
      </header>

      <section className="home-stats" aria-label="Итоги кампании">
        <div className="metric-card">
          <span className="metric-card__label">Звёзды кампании</span>
          <span className="metric-card__value">
            {totalStars} / {MAX_CAMPAIGN_STARS}
          </span>
        </div>
        <div className="metric-card">
          <span className="metric-card__label">Опыт</span>
          <span className="metric-card__value">{player.totalExperience} XP</span>
        </div>
        <div className="metric-card">
          <span className="metric-card__label">Достижения</span>
          <span className="metric-card__value">
            {player.achievements.length} / {ACHIEVEMENTS.length}
          </span>
        </div>
        <div className="metric-card">
          <span className="metric-card__label">Master Balancer</span>
          <span className="metric-card__value">{masterBalancer ? "получено" : "в процессе"}</span>
        </div>
      </section>

      <section className="panel">
        <h2>Итоги уровней</h2>
        <div className="metric-grid">
          {LEVELS.map((level) => (
            <div key={level.levelId} className="metric-card">
              <span className="metric-card__label">{level.title}</span>
              <Stars stars={levels[level.levelId]?.stars ?? 0} />
            </div>
          ))}
        </div>
      </section>

      <div className="home-actions">
        <button
          type="button"
          className="button button--primary"
          onClick={() => navigate("campaign")}
        >
          К карте кампании
        </button>
        <button type="button" className="button" onClick={() => navigate("achievements")}>
          Коллекция достижений
        </button>
        <button type="button" className="button" onClick={() => navigate("home")}>
          На главную
        </button>
      </div>
    </div>
  );
}
