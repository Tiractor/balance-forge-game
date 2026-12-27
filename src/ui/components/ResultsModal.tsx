import { LEVELS, getLevelById, getNextLevel } from "@/data/levels";
import { compareExperiments } from "@/domain/evaluator/comparison";
import { MAX_CAMPAIGN_STARS, clampStars, getAchievement } from "@/domain/evaluator/progression";
import { useProgressStore } from "../state/progressStore";
import { useSettingsStore } from "../state/settingsStore";
import { useUiStore } from "../state/uiStore";
import { useWorkspaceStore } from "../state/workspaceStore";
import { AchievementIcon } from "./AchievementIcon";
import { ResultsTaskCard } from "./ResultsTaskCard";
import { Stars } from "./Stars";

function formatDiffValue(value: number): string {
  return Math.abs(value) >= 100 ? value.toFixed(0) : value.toFixed(3);
}

/** Экран результатов уровня (GDD §8.8, LDD v0.3.12): звёзды, требования, изменения, рекомендации. */
export function ResultsModal() {
  const visible = useWorkspaceStore((state) => state.resultsVisible);
  const submission = useWorkspaceStore((state) => state.submission);
  const alternativeSubmission = useWorkspaceStore((state) => state.alternativeSubmission);
  const completion = useWorkspaceStore((state) => state.completion);
  const levelId = useWorkspaceStore((state) => state.levelId);
  const history = useWorkspaceStore((state) => state.history);
  const closeResults = useWorkspaceStore((state) => state.closeResults);
  const openLevel = useWorkspaceStore((state) => state.openLevel);
  const player = useProgressStore((state) => state.player);
  const levelsProgress = useProgressStore((state) => state.levels);
  const reviewerMode = useSettingsStore((state) => state.reviewerMode);
  const navigate = useUiStore((state) => state.navigate);
  const openPurchaseModal = useUiStore((state) => state.openPurchaseModal);

  if (!visible || !submission || !levelId) {
    return null;
  }
  const level = getLevelById(levelId);
  const evaluation = completion?.evaluation ?? submission.evaluation;
  const next = getNextLevel(levelId);
  const stars = evaluation.stars;
  const testerComment = level.diagnostics.find(
    (material) => material.kind === "tester-comment",
  )?.text;
  const levelHistory = history.filter((record) => record.levelId === levelId);
  const previousRecord = levelHistory.at(-2);
  const currentRecord = levelHistory.at(-1);
  const comparison =
    previousRecord && currentRecord ? compareExperiments(previousRecord, currentRecord) : null;
  const completedLevels = LEVELS.filter(
    (item) => clampStars(levelsProgress[item.levelId]?.stars ?? 0) >= 1,
  ).length;
  const totalStars = LEVELS.reduce(
    (sum, item) => sum + clampStars(levelsProgress[item.levelId]?.stars ?? 0),
    0,
  );
  const campaignPercent = Math.round((totalStars / MAX_CAMPAIGN_STARS) * 100);
  const passed = stars > 0;

  const goToCampaign = () => {
    closeResults();
    navigate("campaign");
  };
  const goToAchievements = () => {
    closeResults();
    navigate("achievements");
  };
  const goToFinale = () => {
    closeResults();
    navigate("finale");
  };
  const goNext = () => {
    if (!next) {
      goToCampaign();
      return;
    }
    const paywalled = next.requiresFullVersion && !player.fullVersionUnlocked && !reviewerMode;
    closeResults();
    if (paywalled) {
      navigate("campaign");
      openPurchaseModal(next.levelId);
      return;
    }
    void openLevel(next.levelId).then(() => navigate("level"));
  };

  return (
    <dialog open className="modal-overlay" aria-label="Результаты уровня">
      <div className="modal modal--wide results-modal">
        <header className="results-header">
          <div className="results-header__title">
            <span className="chip chip--gold">
              Уровень {level.levelId.slice(-2)} · Глава {level.chapterId}
            </span>
            <h2>Результат: {level.title}</h2>
            <p className="muted">
              Финальная оценка: {submission.simulations} симуляций, seed {submission.seedValue}
            </p>
          </div>
          <div className={`results-header__stars ${passed ? "results-header__stars--pass" : ""}`}>
            <Stars stars={stars} size="lg" />
            <span className={`chip ${passed ? "chip--accent" : "chip--danger"}`}>
              {passed ? "Задача выполнена" : "Задача не выполнена"}
            </span>
          </div>
        </header>

        <p className={`results-note ${passed ? "results-note--pass" : "results-note--fail"}`}>
          {passed
            ? `Уровень пройден. Звёзд: ${stars} из 3.`
            : "Требования не выполнены. Посмотрите, какие условия не достигнуты, измените параметры и попробуйте снова."}
        </p>

        {testerComment && (
          <p className="results-note results-note--comment">
            <strong>Комментарий тестировщика:</strong> {testerComment}
          </p>
        )}

        {completion && (
          <div className="results-rewards">
            <div className="reward-pill reward-pill--xp">
              <span className="reward-pill__label">Опыт</span>
              <strong className="reward-pill__value">+{completion.xpGain} XP</strong>
            </div>
            {completion.newStars > completion.previousStars && (
              <div className="reward-pill reward-pill--stars">
                <span className="reward-pill__label">Звёзды уровня</span>
                <strong className="reward-pill__value">
                  {completion.previousStars} → {completion.newStars} ★
                </strong>
              </div>
            )}
            <div className="reward-pill">
              <span className="reward-pill__label">Звёзды кампании</span>
              <strong className="reward-pill__value">
                {totalStars} / {MAX_CAMPAIGN_STARS}
              </strong>
            </div>
          </div>
        )}

        {completion && completion.newAchievements.length > 0 && (
          <div className="results-achievements">
            <h3>Новые достижения</h3>
            <div className="results-achievements__list">
              {completion.newAchievements.map((achievementId) => {
                const achievement = getAchievement(achievementId);
                if (!achievement) {
                  return null;
                }
                return (
                  <div key={achievementId} className="achievement-unlock-card">
                    <AchievementIcon icon={achievement.icon} size={44} />
                    <div>
                      <strong>{achievement.title}</strong>
                      <span className="muted">{achievement.description}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        <div className="campaign-progress">
          <div className="campaign-progress__head">
            <span>Прогресс кампании</span>
            <span className="muted">
              Уровней: {completedLevels} / {LEVELS.length} · Звёзд: {totalStars} /{" "}
              {MAX_CAMPAIGN_STARS}
            </span>
          </div>
          <div className="progress-track" aria-hidden="true">
            <span className="progress-track__fill" style={{ width: `${campaignPercent}%` }} />
          </div>
        </div>

        {comparison && previousRecord && currentRecord && (
          <div className="results-comparison">
            <h3>Сравнение с предыдущим экспериментом</h3>
            <p className="muted">
              Стоимость: {comparison.costDiff.from} → {comparison.costDiff.to} (Δ{" "}
              {comparison.costDiff.delta}) · изменённых метрик: {comparison.metricDiffs.length} ·
              целевая функция:{" "}
              {comparison.objectiveDiff
                ? `${comparison.objectiveDiff.from.toFixed(4)} → ${comparison.objectiveDiff.to.toFixed(4)}`
                : "—"}
            </p>
            {comparison.metricDiffs.length > 0 && (
              <div className="comparison-deltas">
                {comparison.metricDiffs.slice(0, 4).map((diff) => (
                  <span
                    key={diff.metric}
                    className={`chip ${
                      diff.delta > 0 ? "chip--accent" : diff.delta < 0 ? "chip--danger" : ""
                    }`}
                  >
                    {diff.metric}: {formatDiffValue(diff.from)} → {formatDiffValue(diff.to)}
                  </span>
                ))}
              </div>
            )}
          </div>
        )}

        {levelId === "level-09" && alternativeSubmission && (
          <p className="muted">
            Альтернативная конфигурация (не выбрана): звёзд {alternativeSubmission.evaluation.stars}
            {alternativeSubmission.evaluation.tasks[0]?.objective !== undefined &&
              `, J = ${alternativeSubmission.evaluation.tasks[0].objective?.toFixed(4)}`}
            . Обе конфигурации проверены на Validation Seed.
          </p>
        )}

        <div className="results-tasks">
          {evaluation.tasks.map((taskEvaluation) => {
            const task = level.tasks.find((item) => item.taskId === taskEvaluation.taskId);
            if (!task) {
              return null;
            }
            return (
              <ResultsTaskCard
                key={task.taskId}
                task={task}
                taskEvaluation={taskEvaluation}
                taskConfig={submission.configuration[task.taskId]}
              />
            );
          })}
        </div>

        <div className="modal__actions">
          <button type="button" className="button" onClick={closeResults}>
            Повторить
          </button>
          <button type="button" className="button" onClick={goToCampaign}>
            К карте кампании
          </button>
          <button type="button" className="button" onClick={goToAchievements}>
            Коллекция достижений
          </button>
          {levelId === "level-10" && stars >= 1 && (
            <button type="button" className="button button--primary" onClick={goToFinale}>
              Финальный экран кампании
            </button>
          )}
          {next && (
            <button type="button" className="button button--primary" onClick={goNext}>
              Следующий уровень: {next.title}
            </button>
          )}
        </div>
      </div>
    </dialog>
  );
}
