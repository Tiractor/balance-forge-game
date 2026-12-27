import type { LevelConfiguration } from "@/domain/evaluator/configuration";
import type { DiagnosticMaterial, LevelDefinition, TaskDefinition } from "@/schemas/level.schema";
import type { ReactNode } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { currentCost, currentPatchSlots } from "../state/workspaceHelpers";
import type { RunSnapshot } from "../state/workspaceHelpers";
import { useWorkspaceStore } from "../state/workspaceStore";
import { buildHistogramData, buildTtkCards, getScenarioOutcome } from "./analytics-helpers";

function pct(value: number | undefined): string {
  return value === undefined ? "—" : `${(value * 100).toFixed(1)}%`;
}

function num(value: number | undefined, digits = 2): string {
  return value === undefined ? "—" : value.toFixed(digits);
}

function StatLine({ items }: { items: Array<{ label: string; value: string }> }) {
  return (
    <div className="metric-grid">
      {items.map((item) => (
        <div key={item.label} className="metric-card">
          <span className="metric-card__label">{item.label}</span>
          <span className="metric-card__value">{item.value}</span>
        </div>
      ))}
    </div>
  );
}

function SimpleBarChart({
  title,
  data,
  color = "#59c3a5",
}: {
  title: string;
  data: Array<{ name: string; value: number }>;
  color?: string;
}) {
  return (
    <div className="chart-block">
      <h3>{title}</h3>
      <div className="chart-block__canvas">
        <ResponsiveContainer width="100%" height={160}>
          <BarChart data={data} margin={{ top: 8, right: 8, bottom: 4, left: -12 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#2a3644" />
            <XAxis dataKey="name" tick={{ fill: "#9fb0c3", fontSize: 11 }} />
            <YAxis tick={{ fill: "#9fb0c3", fontSize: 11 }} />
            <Tooltip
              contentStyle={{ background: "#17222e", border: "1px solid #263545" }}
              labelStyle={{ color: "#e7eef6" }}
            />
            <Bar dataKey="value" fill={color} radius={[4, 4, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

function MatrixTable({ task, metrics }: { task: TaskDefinition; metrics: Record<string, number> }) {
  let rows: string[] = [];
  let cols: string[] = [];
  if (task.scenario.kind === "pvp-matrix") {
    const ids = new Set<string>();
    for (const [a, b] of task.scenario.pairings) {
      ids.add(a);
      ids.add(b);
    }
    rows = [...ids];
    cols = [...ids];
  } else if (task.scenario.kind === "pve-matrix") {
    rows = task.scenario.classes;
    cols = task.scenario.enemies;
  } else {
    return null;
  }
  const nameOf = (id: string) => task.units.find((unit) => unit.id === id)?.name ?? id;
  return (
    <table className="changes-table matrix-table">
      <thead>
        <tr>
          <th>Класс / противник</th>
          {cols.map((col) => (
            <th key={col}>{nameOf(col)}</th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <tr key={row}>
            <td>{nameOf(row)}</td>
            {cols.map((col) => (
              <td key={`${row}-${col}`}>
                {row === col ? "—" : pct(metrics[`pairWr.${row}.${col}`])}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function ChildTable({
  task,
  snapshot,
  mode,
}: {
  task: TaskDefinition;
  snapshot: RunSnapshot;
  mode: "test-planning" | "difficulty";
}) {
  if (task.scenario.kind === "scenario-group") {
    return (
      <table className="changes-table">
        <thead>
          <tr>
            <th>Сценарий</th>
            <th>Выборка</th>
            <th>WR</th>
            <th>Ширина CI</th>
            <th>Draw Rate</th>
          </tr>
        </thead>
        <tbody>
          {task.scenario.scenarios.map((child) => {
            const outcome = getScenarioOutcome(snapshot, task.taskId, child.id)?.result;
            const ciWidth =
              outcome !== undefined
                ? outcome.confidenceIntervalUpper - outcome.confidenceIntervalLower
                : undefined;
            return (
              <tr key={child.id}>
                <td>{child.id}</td>
                <td>{outcome?.totalSimulations ?? "—"}</td>
                <td>{pct(outcome?.winRate)}</td>
                <td>{ciWidth === undefined ? "—" : `${(ciWidth * 100).toFixed(1)} п.п.`}</td>
                <td>{pct(outcome?.drawRate)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    );
  }
  if (task.scenario.kind === "duel-sequence") {
    return (
      <table className="changes-table">
        <thead>
          <tr>
            <th>Столкновение</th>
            <th>Win Rate</th>
            <th>Средняя длительность</th>
          </tr>
        </thead>
        <tbody>
          {task.scenario.encounters.map((encounter) => {
            const outcome = getScenarioOutcome(snapshot, task.taskId, encounter.id)?.result;
            return (
              <tr key={encounter.id}>
                <td>{encounter.id}</td>
                <td>{pct(outcome?.winRate)}</td>
                <td>{num(outcome?.averageRounds)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    );
  }
  return (
    <p className="muted">
      {mode === "difficulty" ? "Нет данных столкновений." : "Нет данных сценариев."}
    </p>
  );
}

export interface MaterialContentProps {
  level: LevelDefinition;
  material: DiagnosticMaterial;
  snapshot: RunSnapshot | null;
  configuration: LevelConfiguration;
}

export function MaterialContent({
  level,
  material,
  snapshot,
  configuration,
}: MaterialContentProps) {
  const gaResult = useWorkspaceStore((state) => state.ga.result);
  const taskId = material.taskId ?? level.tasks[0].taskId;
  const task = level.tasks.find((item) => item.taskId === taskId) ?? level.tasks[0];
  const result = getScenarioOutcome(snapshot, task.taskId, "main")?.result;
  const taskMetrics = snapshot?.evaluation.tasks.find(
    (item) => item.taskId === task.taskId,
  )?.metrics;

  if (!snapshot) {
    return <p className="muted">Диагностический отчёт рассчитывается…</p>;
  }

  const withText = (body: ReactNode) => (
    <>
      {body}
      {material.text && <p className="muted">{material.text}</p>}
    </>
  );

  switch (material.kind) {
    case "combat-report": {
      const playerId = task.units.find((unit) => unit.unitType === "player")?.id ?? "";
      return withText(
        <StatLine
          items={[
            {
              label: "Средний наносимый урон игрока",
              value: num(result?.averageDamageDealtByUnitId[playerId]),
            },
            {
              label: "Средний получаемый урон игрока",
              value: num(result?.averageDamageReceivedByUnitId[playerId]),
            },
            { label: "Средняя длительность, раунды", value: num(result?.averageRounds) },
            { label: "Доля поражений игрока", value: pct(result?.lossRate) },
            { label: "Win Rate игрока", value: pct(result?.winRate) },
          ]}
        />,
      );
    }
    case "ttk-report": {
      const histogram = buildHistogramData(result);
      return withText(
        <>
          <StatLine items={buildTtkCards(result)} />
          {material.showHistogram && histogram && (
            <SimpleBarChart title={histogram.title} data={histogram.data} />
          )}
        </>,
      );
    }
    case "armor-profile": {
      const dummies = task.units.filter((unit) => unit.unitType === "dummy");
      return withText(
        <table className="changes-table">
          <thead>
            <tr>
              <th>Манекен</th>
              <th>Base DEF</th>
              <th>Текущий DEF</th>
              <th>Средний урон</th>
              <th>TTK</th>
            </tr>
          </thead>
          <tbody>
            {dummies.map((dummy) => {
              const child =
                task.scenario.kind === "scenario-group"
                  ? task.scenario.scenarios.find(
                      (item) => item.kind === "dummy" && item.dummy === dummy.id,
                    )
                  : undefined;
              const childOutcome = child
                ? getScenarioOutcome(snapshot, task.taskId, child.id)?.result
                : undefined;
              return (
                <tr key={dummy.id}>
                  <td>{dummy.name}</td>
                  <td>{dummy.stats.defense}</td>
                  <td>{configuration[task.taskId]?.[dummy.id]?.defense ?? dummy.stats.defense}</td>
                  <td>{num(childOutcome?.averageDamage)}</td>
                  <td>{num(childOutcome?.averageTtk)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>,
      );
    }
    case "patch-budget": {
      const limit = level.patchSlots?.limit;
      return withText(
        <StatLine
          items={[
            { label: "Текущая стоимость C", value: `${currentCost(level, configuration)}` },
            { label: "Сейчас Patch Slots", value: `${currentPatchSlots(level, configuration)}` },
            ...(limit !== undefined ? [{ label: "Лимит Patch Slots", value: `${limit}` }] : []),
          ]}
        />,
      );
    }
    case "matchup-report":
    case "release-report":
      return withText(
        <>
          {taskMetrics && <MatrixTable task={task} metrics={taskMetrics} />}
          {taskMetrics && (
            <StatLine
              items={[
                {
                  label: "Spread",
                  value:
                    taskMetrics.spread === undefined
                      ? "—"
                      : `${(taskMetrics.spread * 100).toFixed(1)} п.п.`,
                },
                { label: "Max Draw Rate", value: pct(taskMetrics.maxDr) },
              ]}
            />
          )}
        </>,
      );
    case "test-planning":
      return withText(<ChildTable task={task} snapshot={snapshot} mode="test-planning" />);
    case "difficulty-report":
      return withText(<ChildTable task={task} snapshot={snapshot} mode="difficulty" />);
    case "class-balance":
      return withText(
        level.tasks.map((item) => {
          const outcome = getScenarioOutcome(snapshot, item.taskId, "main")?.result;
          return (
            <p key={item.taskId} className="muted">
              <strong>{item.title}:</strong> TTK/HitsToDefeat {num(outcome?.averageTtk)} · средний
              урон {num(outcome?.averageDamage)}
            </p>
          );
        }),
      );
    case "balance-report": {
      const objective = snapshot.evaluation.tasks.find(
        (item) => item.taskId === task.taskId,
      )?.objective;
      return withText(
        <StatLine
          items={[
            { label: "Win Rate", value: pct(result?.winRate) },
            { label: "Средняя длительность", value: num(result?.averageRounds) },
            {
              label: "Целевая функция J",
              value: objective === undefined ? "—" : objective.toFixed(4),
            },
          ]}
        />,
      );
    }
    case "optimization-history": {
      if (!gaResult) {
        return (
          <p className="muted">
            {material.text || "Запустите GA, чтобы увидеть историю оптимизации."}
          </p>
        );
      }
      return (
        <>
          <div className="chart-block">
            <h3>Лучшее значение J по поколениям</h3>
            <div className="chart-block__canvas">
              <ResponsiveContainer width="100%" height={170}>
                <LineChart
                  data={gaResult.history.map((value, index) => ({ name: `${index}`, value }))}
                  margin={{ top: 8, right: 12, bottom: 4, left: -8 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#2a3644" />
                  <XAxis dataKey="name" tick={{ fill: "#9fb0c3", fontSize: 11 }} />
                  <YAxis tick={{ fill: "#9fb0c3", fontSize: 11 }} />
                  <Line type="monotone" dataKey="value" stroke="#f2b84b" dot={false} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>
          <p className="muted">
            Поколений: {gaResult.generations} · оценок: {gaResult.evaluations} · лучшее J на
            обучении: {gaResult.bestObjectiveTraining.toFixed(4)}
          </p>
        </>
      );
    }
    case "test-report":
      return withText(
        <StatLine
          items={[
            { label: "Win Rate", value: pct(result?.winRate) },
            { label: "Draw Rate", value: pct(result?.drawRate) },
            { label: "Средняя длительность", value: num(result?.averageRounds) },
          ]}
        />,
      );
    case "combat-log":
    case "tester-comment":
      return material.text ? <p className="muted">{material.text}</p> : null;
  }
}
