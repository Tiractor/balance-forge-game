import { comparisonToCsv, comparisonToJson } from "@/data/services/exportService";
import { compareExperiments } from "@/domain/evaluator/comparison";
import { STAT_LABELS } from "@/domain/types/units";
import type { ExperimentRecord } from "@/schemas/progress.schema";
import { useState } from "react";
import { useWorkspaceStore } from "../state/workspaceStore";
import { downloadText } from "../utils/download";

const MODE_LABELS: Record<ExperimentRecord["mode"], string> = {
  preview: "проверка",
  evaluation: "финальная оценка",
  manual: "ручной прогон",
  ga: "GA",
};

function formatTime(timestamp: number): string {
  return new Date(timestamp).toLocaleString("ru-RU", {
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

function shortId(id: string): string {
  return id.length > 18 ? `${id.slice(0, 18)}…` : id;
}

function formatValue(value: number): string {
  return Math.abs(value) >= 100 ? value.toFixed(0) : value.toFixed(2);
}

export function HistoryPanel() {
  const history = useWorkspaceStore((state) => state.history);
  const levelId = useWorkspaceStore((state) => state.levelId);
  const levelHistory = history.filter((record) => record.levelId === levelId).slice(-12);
  const [leftId, setLeftId] = useState<string>("");
  const [rightId, setRightId] = useState<string>("");

  const left = levelHistory.find((record) => record.experimentId === leftId) ?? levelHistory.at(-2);
  const right =
    levelHistory.find((record) => record.experimentId === rightId) ?? levelHistory.at(-1);
  const comparison = left && right ? compareExperiments(left, right) : null;

  return (
    <details className="panel history-panel" open>
      <summary>
        <strong>История экспериментов</strong>{" "}
        <span className="muted">({levelHistory.length} записей)</span>
      </summary>
      {levelHistory.length === 0 ? (
        <p className="muted">Экспериментов пока нет — запустите проверку или отправку решения.</p>
      ) : (
        <ul className="history-list">
          {[...levelHistory].reverse().map((record) => (
            <li key={record.experimentId}>
              <span className="chip">{MODE_LABELS[record.mode]}</span>
              <span>
                {record.taskId}: C={record.cost}
                {record.patchSlotsUsed !== undefined && `, слотов ${record.patchSlotsUsed}`}
                {record.stars !== undefined && `, ★${record.stars}`}
                {record.objectiveValue !== undefined && `, J=${record.objectiveValue.toFixed(4)}`}
              </span>
              <span className="muted">{formatTime(record.timestamp)}</span>
              {record.selectedSolution && <span className="chip">{record.selectedSolution}</span>}
            </li>
          ))}
        </ul>
      )}

      {levelHistory.length >= 2 && comparison && left && right && (
        <div className="comparison-block">
          <h3>Сравнение экспериментов</h3>
          <div className="comparison-selects">
            <label>
              Эксперимент A
              <select value={left.experimentId} onChange={(event) => setLeftId(event.target.value)}>
                {levelHistory.map((record) => (
                  <option key={record.experimentId} value={record.experimentId}>
                    {formatTime(record.timestamp)} · {MODE_LABELS[record.mode]} ·{" "}
                    {shortId(record.experimentId)}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Эксперимент B
              <select
                value={right.experimentId}
                onChange={(event) => setRightId(event.target.value)}
              >
                {levelHistory.map((record) => (
                  <option key={record.experimentId} value={record.experimentId}>
                    {formatTime(record.timestamp)} · {MODE_LABELS[record.mode]} ·{" "}
                    {shortId(record.experimentId)}
                  </option>
                ))}
              </select>
            </label>
          </div>

          {comparison.warnings.map((warning) => (
            <p key={warning} className="results-note results-note--fail">
              {warning}
            </p>
          ))}
          <table className="changes-table">
            <thead>
              <tr>
                <th>Показатель</th>
                <th>A</th>
                <th>B</th>
                <th>Δ</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>Стоимость C</td>
                <td>{comparison.costDiff.from}</td>
                <td>{comparison.costDiff.to}</td>
                <td>{comparison.costDiff.delta}</td>
              </tr>
              {comparison.objectiveDiff && (
                <tr>
                  <td>Целевая функция J</td>
                  <td>{comparison.objectiveDiff.from.toFixed(4)}</td>
                  <td>{comparison.objectiveDiff.to.toFixed(4)}</td>
                  <td>{comparison.objectiveDiff.delta.toFixed(4)}</td>
                </tr>
              )}
              {comparison.metricDiffs.map((diff) => (
                <tr key={diff.metric}>
                  <td>{diff.metric}</td>
                  <td>{formatValue(diff.from)}</td>
                  <td>{formatValue(diff.to)}</td>
                  <td>{formatValue(diff.delta)}</td>
                </tr>
              ))}
              {comparison.configurationDiffs.map((diff) => (
                <tr key={`${diff.unitId}-${diff.stat}`}>
                  <td>
                    {diff.unitId}.{STAT_LABELS[diff.stat]}
                  </td>
                  <td>{formatValue(diff.from)}</td>
                  <td>{formatValue(diff.to)}</td>
                  <td>{formatValue(diff.delta)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="muted">
            Seed: {comparison.sameSeed ? "одинаковый" : "разный"} · выборка A:{" "}
            {comparison.simulationsFrom ?? "—"} · выборка B: {comparison.simulationsTo ?? "—"}
          </p>
          <div className="simulation-panel__actions">
            <button
              type="button"
              className="button"
              onClick={() =>
                downloadText(
                  "balance-forge-comparison.json",
                  comparisonToJson(comparison),
                  "application/json",
                )
              }
            >
              Экспорт сравнения (JSON)
            </button>
            <button
              type="button"
              className="button"
              onClick={() =>
                downloadText(
                  "balance-forge-comparison.csv",
                  comparisonToCsv(comparison),
                  "text/csv",
                )
              }
            >
              Экспорт сравнения (CSV)
            </button>
          </div>
        </div>
      )}
    </details>
  );
}
