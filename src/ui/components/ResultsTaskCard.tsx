import { describeParameterChanges } from "@/domain/evaluator/configuration";
import type { TaskEvaluation } from "@/domain/evaluator/evaluator";
import { buildRecommendations } from "@/domain/evaluator/recommendations";
import type { TaskConfiguration } from "@/domain/simulation/scenarios";
import { STAT_LABELS } from "@/domain/types/units";
import type { TaskDefinition } from "@/schemas/level.schema";
import { CheckRow } from "./CheckRow";
import { Stars } from "./Stars";
import { buildMetricCards } from "./analytics-helpers";

function formatStat(stat: string, value: number): string {
  return stat === "armorPenetration" ? value.toFixed(2) : `${value}`;
}

interface ResultsTaskCardProps {
  task: TaskDefinition;
  taskEvaluation: TaskEvaluation;
  taskConfig: TaskConfiguration | undefined;
}

export function ResultsTaskCard({ task, taskEvaluation, taskConfig }: ResultsTaskCardProps) {
  const changes = taskConfig
    ? describeParameterChanges(task, taskConfig).filter((change) => change.delta !== 0)
    : [];
  const cards = buildMetricCards(task, taskEvaluation);
  const recommendations = buildRecommendations(task, taskEvaluation);

  return (
    <section className="results-task">
      <h3 className="results-task__title">
        <span>{task.title}</span>
        <Stars stars={taskEvaluation.stars} />
        <span className="results-task__stars-label">{taskEvaluation.stars} ★</span>
      </h3>
      {taskEvaluation.blocking
        .filter((check) => !check.passed)
        .map((check) => (
          <p key={`${check.label}-${check.actual}`} className="results-note results-note--fail">
            {check.label}: {check.actual} (требуется {check.target})
          </p>
        ))}
      <div className="metric-grid">
        {cards.map((card) => (
          <div key={card.label} className="metric-card">
            <span className="metric-card__label">{card.label}</span>
            <span className="metric-card__value">{card.value}</span>
          </div>
        ))}
      </div>
      <div className="checks-block">
        {taskEvaluation.checks.map((check) => (
          <CheckRow key={`${check.tier}-${check.label}`} check={check} />
        ))}
      </div>

      {recommendations.length > 0 && (
        <div className="recommendations-block">
          <h4>Что можно улучшить</h4>
          <ul className="recommendation-list">
            {recommendations.map((recommendation) => (
              <li
                key={`${recommendation.tier}-${recommendation.label}`}
                className="recommendation-item"
              >
                <span className="tier-badge">
                  {recommendation.tier === "blocking"
                    ? "!"
                    : recommendation.tier === "one"
                      ? "1★"
                      : recommendation.tier === "two"
                        ? "2★"
                        : "3★"}
                </span>
                <div>
                  <strong>{recommendation.label}</strong>
                  <p className="muted">{recommendation.hint}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}

      <h4>Изменения характеристик (C = {taskEvaluation.cost})</h4>
      {changes.length === 0 ? (
        <p className="muted">Параметры не изменялись относительно исходных.</p>
      ) : (
        <table className="changes-table">
          <thead>
            <tr>
              <th>Объект</th>
              <th>Параметр</th>
              <th>Было</th>
              <th>Стало</th>
              <th>Δ</th>
            </tr>
          </thead>
          <tbody>
            {changes.map((change) => (
              <tr key={`${change.unitId}-${change.stat}`}>
                <td>{change.unitName}</td>
                <td>{STAT_LABELS[change.stat]}</td>
                <td>{formatStat(change.stat, change.initial)}</td>
                <td>{formatStat(change.stat, change.current)}</td>
                <td>
                  {change.delta > 0 ? "+" : ""}
                  {formatStat(change.stat, change.delta)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}
