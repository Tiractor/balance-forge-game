import { computeTaskCost } from "@/domain/evaluator/configuration";
import type { LevelDefinition } from "@/schemas/level.schema";
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useWorkspaceStore } from "../state/workspaceStore";

interface GaPanelProps {
  level: LevelDefinition;
}

function formatConfig(
  config: Record<string, { hp: number; attack: number; defense: number; armorPenetration: number }>,
): string {
  return Object.entries(config)
    .map(
      ([unitId, stats]) =>
        `${unitId}: HP ${stats.hp}, ATK ${stats.attack}, DEF ${stats.defense}, PEN ${stats.armorPenetration.toFixed(2)}`,
    )
    .join("; ");
}

/** Панель уровня 9: ручная и автоматическая конфигурации, сравнение и выбор итоговой. */
export function GaPanel({ level }: GaPanelProps) {
  const ga = useWorkspaceStore((state) => state.ga);
  const running = useWorkspaceStore((state) => state.running);
  const preview = useWorkspaceStore((state) => state.preview);
  const configuration = useWorkspaceStore((state) => state.configuration);
  const selectedSolution = useWorkspaceStore((state) => state.selectedSolution);
  const comparisonViewed = useWorkspaceStore((state) => state.comparisonViewed);
  const runAutoBalance = useWorkspaceStore((state) => state.runAutoBalance);
  const selectSolution = useWorkspaceStore((state) => state.selectSolution);
  const markComparisonViewed = useWorkspaceStore((state) => state.markComparisonViewed);

  if (!level.genetic) {
    return null;
  }
  const disabled = running !== null;
  const task = level.tasks[0];
  const manualConfig = configuration[task.taskId];
  const manualCost = preview?.evaluation.tasks[0]?.cost ?? 0;
  const manualJ = preview?.evaluation.tasks[0]?.objective;
  const gaCost = ga.result ? computeTaskCost(task, ga.result.bestConfiguration) : undefined;
  const chipLabel =
    selectedSolution === "auto"
      ? "Выбрано: Automated"
      : selectedSolution === "manual"
        ? "Выбрано: Manual"
        : "Решение не выбрано";

  return (
    <section className="panel ga-panel" aria-label="Автоматическая балансировка">
      <header className="panel__header">
        <h2>Manual vs Automated (GA)</h2>
        <span className="chip">{chipLabel}</span>
      </header>
      <p className="muted">
        J(θ) = ((WR − 0.60)/0.10)² + ((AT − 7)/2)² + 0.1·(C/10)² — меньше лучше. GA обучается на
        Training Seed; обе конфигурации проверяются на Validation Seed. GA обязателен.
      </p>

      <div className="ga-columns">
        <article className="ga-card">
          <h3>Manual Configuration</h3>
          <p className="muted">{manualConfig ? formatConfig(manualConfig) : "—"}</p>
          <p>
            C = {manualCost}
            {manualJ !== undefined && ` · J = ${manualJ.toFixed(4)}`}
          </p>
          <label className="checkbox-label">
            <input
              type="radio"
              name="level9-solution"
              checked={selectedSolution === "manual"}
              disabled={disabled}
              onChange={() => selectSolution("manual")}
            />
            Выбрать ручную конфигурацию
          </label>
        </article>

        <article className="ga-card">
          <h3>Automated Configuration</h3>
          {ga.result ? (
            <>
              <p className="muted">{formatConfig(ga.result.bestConfiguration)}</p>
              <p>
                C = {gaCost} · J (обучение) = {ga.result.bestObjectiveTraining.toFixed(4)}
              </p>
              <p className="muted">
                Поколений: {ga.result.generations}; оценок: {ga.result.evaluations}; остановка:{" "}
                {ga.result.stopReason === "stagnation" ? "стагнация" : "лимит поколений"}
              </p>
            </>
          ) : (
            <p className="muted">GA ещё не запускался.</p>
          )}
          <label className="checkbox-label">
            <input
              type="radio"
              name="level9-solution"
              checked={selectedSolution === "auto"}
              disabled={disabled || !ga.result}
              onChange={() => selectSolution("auto")}
            />
            Выбрать автоматическую конфигурацию
          </label>
        </article>
      </div>

      <div className="simulation-panel__actions">
        <button
          type="button"
          className="button"
          onClick={() => void runAutoBalance()}
          disabled={disabled}
        >
          {ga.status === "running" ? "Генетический алгоритм…" : "Запустить автобалансировку"}
        </button>
        <button
          type="button"
          className="button"
          disabled={disabled || !ga.result || !preview}
          onClick={markComparisonViewed}
        >
          {comparisonViewed ? "Сравнение просмотрено ✓" : "Просмотреть сравнение конфигураций"}
        </button>
      </div>

      {ga.result && (
        <div className="chart-block">
          <h3>История оптимизации: лучшее J по поколениям</h3>
          <div className="chart-block__canvas">
            <ResponsiveContainer width="100%" height={160}>
              <LineChart
                data={ga.result.history.map((value, index) => ({ name: `${index}`, value }))}
                margin={{ top: 8, right: 12, bottom: 4, left: -8 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#2a3644" />
                <XAxis dataKey="name" tick={{ fill: "#9fb0c3", fontSize: 11 }} />
                <YAxis tick={{ fill: "#9fb0c3", fontSize: 11 }} />
                <Tooltip
                  contentStyle={{ background: "#17222e", border: "1px solid #263545" }}
                  labelStyle={{ color: "#e7eef6" }}
                />
                <Line type="monotone" dataKey="value" stroke="#59c3a5" dot={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>
          {comparisonViewed && preview && (
            <p className="muted">
              Сравнение подтверждено: Manual C = {manualCost}, J ={" "}
              {manualJ === undefined ? "—" : manualJ.toFixed(4)}; Automated C = {gaCost}, J обучения
              = {gaResultTraining(ga.result.bestObjectiveTraining)}.
            </p>
          )}
        </div>
      )}
    </section>
  );
}

function gaResultTraining(value: number): string {
  return value.toFixed(4);
}
