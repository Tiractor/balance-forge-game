import type { TaskEvaluation } from "@/domain/evaluator/evaluator";
import { buildRecommendations } from "@/domain/evaluator/recommendations";
import type { TaskDefinition } from "@/schemas/level.schema";
import type { RunSnapshot } from "../state/workspaceHelpers";
import { CheckRow } from "./CheckRow";
import { BarCard, LineCard } from "./MiniCharts";
import { RecommendationList } from "./RecommendationList";
import { Stars } from "./Stars";
import {
  buildChartData,
  buildHistogramData,
  buildMetricCards,
  buildTtkCards,
  getScenarioOutcome,
} from "./analytics-helpers";

interface AnalyticsPanelProps {
  task: TaskDefinition;
  evaluation: TaskEvaluation | null;
  snapshot: RunSnapshot | null;
}

const DIFFICULTY_TARGETS = [80, 65, 50];

export function AnalyticsPanel({ task, evaluation, snapshot }: AnalyticsPanelProps) {
  const cards = evaluation ? buildMetricCards(task, evaluation) : [];
  const chart = evaluation ? buildChartData(task, evaluation) : null;
  const mainResult = getScenarioOutcome(snapshot, task.taskId, "main")?.result;
  const isStand = task.scenario.kind === "dummy" || task.scenario.kind === "turret";
  const ttkCards = isStand ? buildTtkCards(mainResult) : [];
  const histogram = isStand ? buildHistogramData(mainResult) : null;
  const recommendations = evaluation && snapshot ? buildRecommendations(task, evaluation) : [];
  const totalChecks = evaluation ? evaluation.checks.length : 0;
  const passedChecks = evaluation ? evaluation.checks.filter((check) => check.passed).length : 0;
  const blockingFailed = evaluation
    ? evaluation.blocking.filter((check) => !check.passed).length
    : 0;
  const passedPercent = totalChecks > 0 ? Math.round((passedChecks / totalChecks) * 100) : 0;
  const difficultyData =
    task.scenario.kind === "duel-sequence"
      ? task.scenario.encounters.map((encounter, index) => ({
          name: `С${index + 1}`,
          target: DIFFICULTY_TARGETS[index] ?? 0,
          actual: Number(((evaluation?.metrics[`${encounter.id}.wr`] ?? 0) * 100).toFixed(1)),
        }))
      : [];

  return (
    <section className="panel analytics-panel" aria-label="Аналитика">
      <header className="panel__header">
        <h2>Аналитика</h2>
        {snapshot && (
          <span className="chip">
            {snapshot.simulations} симуляций · seed {snapshot.seedValue}
          </span>
        )}
      </header>

      {!snapshot || !evaluation ? (
        <p className="muted">
          Нажмите «Проверить», чтобы запустить предварительную серию симуляций, или «Сдать решение»
          для финальной оценки.
        </p>
      ) : (
        <>
          <div
            className={`analytics-summary ${blockingFailed > 0 ? "analytics-summary--warn" : ""}`}
          >
            <div className="analytics-summary__top">
              <Stars stars={evaluation.stars} />
              <span className="analytics-summary__status">
                {blockingFailed > 0
                  ? `Нарушено ограничений: ${blockingFailed}`
                  : `Условий выполнено: ${passedChecks} из ${totalChecks}`}
              </span>
            </div>
            <div className="progress-track" aria-hidden="true">
              <span
                className={`progress-track__fill ${
                  blockingFailed > 0 ? "progress-track__fill--warn" : ""
                }`}
                style={{ width: `${passedPercent}%` }}
              />
            </div>
          </div>

          <div className="metric-grid">
            {cards.map((card) => (
              <div key={card.label} className="metric-card">
                <span className="metric-card__label">{card.label}</span>
                <span className="metric-card__value">{card.value}</span>
              </div>
            ))}
          </div>

          {chart && <BarCard title={chart.title} data={chart.data} />}
          {difficultyData.length > 0 && (
            <LineCard
              title="Кривая сложности: цель и факт (Win Rate, %)"
              data={difficultyData}
              lines={[
                { key: "target", color: "#9fb0c3", dashed: true },
                { key: "actual", color: "#59c3a5" },
              ]}
            />
          )}

          {ttkCards.length > 0 && (
            <div className="metric-grid">
              {ttkCards.map((card) => (
                <div key={card.label} className="metric-card">
                  <span className="metric-card__label">{card.label}</span>
                  <span className="metric-card__value">{card.value}</span>
                </div>
              ))}
            </div>
          )}
          {histogram && <BarCard title={histogram.title} data={histogram.data} height={160} />}

          {evaluation.blocking.length > 0 && (
            <div className="checks-block">
              <h3>Ограничения</h3>
              {evaluation.blocking.map((check) => (
                <CheckRow
                  key={`${check.label}-${check.actual}`}
                  check={check}
                  variant="constraint"
                />
              ))}
            </div>
          )}

          <div className="checks-block">
            <h3>Условия звёзд</h3>
            {evaluation.checks.map((check) => (
              <CheckRow key={`${check.tier}-${check.label}`} check={check} />
            ))}
          </div>
        </>
      )}

      {recommendations.length > 0 && (
        <div className="recommendations-block">
          <h3>Диагностические рекомендации</h3>
          <RecommendationList recommendations={recommendations} />
        </div>
      )}
    </section>
  );
}
