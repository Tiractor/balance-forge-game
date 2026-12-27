import {
  type LevelConfiguration,
  describeParameterChanges,
} from "@/domain/evaluator/configuration";
import { STAT_LABELS, type StatKey } from "@/domain/types/units";
import type { LevelDefinition } from "@/schemas/level.schema";
import { currentCost, currentPatchSlots } from "../state/workspaceHelpers";

function formatValue(stat: StatKey, value: number): string {
  return stat === "armorPenetration" ? value.toFixed(2) : `${value}`;
}

interface PlanRow {
  key: string;
  taskTitle: string;
  unitName: string;
  stat: StatKey;
  initial: number;
  current: number;
  delta: number;
  cost: number;
}

export function PatchPlan({
  level,
  configuration,
}: {
  level: LevelDefinition;
  configuration: LevelConfiguration;
}) {
  const rows: PlanRow[] = [];
  for (const task of level.tasks) {
    const taskConfig = configuration[task.taskId];
    if (!taskConfig) {
      continue;
    }
    for (const change of describeParameterChanges(task, taskConfig)) {
      if (change.delta === 0) {
        continue;
      }
      const param = task.editableParameters.find(
        (item) => item.unitId === change.unitId && item.stat === change.stat,
      );
      rows.push({
        key: `${task.taskId}-${change.unitId}-${change.stat}`,
        taskTitle: task.title,
        unitName: change.unitName,
        stat: change.stat,
        initial: change.initial,
        current: change.current,
        delta: change.delta,
        cost: param ? Math.round(Math.abs(change.delta) / param.step) : 0,
      });
    }
  }
  const totalCost = currentCost(level, configuration);
  const slots = currentPatchSlots(level, configuration);
  const slotsLimit = level.patchSlots;
  const multiTask = level.tasks.length > 1;

  return (
    <section className="panel patch-plan" aria-label="Patch Plan">
      <header className="panel__header">
        <h2>Patch Plan — план изменений</h2>
        <span className="chip">C = {totalCost}</span>
        {slotsLimit && (
          <span className={`chip ${slots > slotsLimit.limit ? "chip--danger" : ""}`}>
            Patch Slots: {slots} / {slotsLimit.limit}
          </span>
        )}
      </header>

      {rows.length === 0 ? (
        <p className="muted">
          Изменений пока нет. Меняйте параметры — здесь появится список изменений, стоимость и
          занятые слоты.
        </p>
      ) : (
        <table className="changes-table">
          <thead>
            <tr>
              {multiTask && <th>Заказ</th>}
              <th>Объект</th>
              <th>Параметр</th>
              <th>Исходное</th>
              <th>Новое</th>
              <th>Δ</th>
              <th>Стоимость</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.key}>
                {multiTask && <td>{row.taskTitle}</td>}
                <td>{row.unitName}</td>
                <td>{STAT_LABELS[row.stat]}</td>
                <td>{formatValue(row.stat, row.initial)}</td>
                <td>{formatValue(row.stat, row.current)}</td>
                <td>
                  {row.delta > 0 ? "+" : ""}
                  {formatValue(row.stat, row.delta)}
                </td>
                <td>{row.cost}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      {slotsLimit && (
        <p
          className={`muted patch-plan__slots ${slots > slotsLimit.limit ? "patch-plan__slots--over" : ""}`}
        >
          {slotsLimit.label ?? `Patch Slots = ${slotsLimit.limit}`}: использовано {slots} из{" "}
          {slotsLimit.limit}. Одна изменённая характеристика занимает один слот независимо от
          величины изменения.
        </p>
      )}
    </section>
  );
}
