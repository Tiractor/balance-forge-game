import type { TaskConfiguration } from "@/domain/simulation/scenarios";
import {
  STAT_GLOBAL_RANGES,
  STAT_KEYS,
  STAT_LABELS,
  type StatKey,
  type UnitDefinition,
} from "@/domain/types/units";
import type { TaskDefinition } from "@/schemas/level.schema";
import { StatControl } from "./StatControl";
import { StatMeter } from "./StatMeter";
import { UnitAvatar, unitArchetypeLabel } from "./UnitAvatar";

export interface EditorTask {
  task: TaskDefinition;
  config: TaskConfiguration;
}

interface ParameterEditorProps {
  tasks: EditorTask[];
  disabled: boolean;
  onStatChange: (taskId: string, unitId: string, stat: StatKey, value: number) => void;
}

const PASSIVE_LABELS: Record<UnitDefinition["passiveAbility"], string> = {
  none: "",
  fortify: "Fortify: один удар −25% при HP ≤ 50%",
  combo: "Combo: каждая 3-я атака ×1.2",
};

function formatStatValue(stat: StatKey, value: number): string {
  return stat === "armorPenetration" ? value.toFixed(2) : `${value}`;
}

function TaskUnits({
  task,
  config,
  disabled,
  onStatChange,
}: {
  task: TaskDefinition;
  config: TaskConfiguration;
  disabled: boolean;
  onStatChange: (taskId: string, unitId: string, stat: StatKey, value: number) => void;
}) {
  return (
    <>
      {task.units.map((unit) => {
        const stats = config[unit.id] ?? unit.stats;
        const changedCount = STAT_KEYS.filter(
          (stat) => Math.abs(stats[stat] - unit.stats[stat]) > 1e-9,
        ).length;
        return (
          <article
            key={`${task.taskId}-${unit.id}`}
            className={`unit-card unit-card--${unit.unitType} ${
              changedCount > 0 ? "unit-card--changed" : ""
            }`}
          >
            <header className="unit-card__header">
              <div className="unit-card__identity">
                <UnitAvatar unitType={unit.unitType} unitId={unit.id} name={unit.name} size={52} />
                <div>
                  <h3>{unit.name}</h3>
                  <span className="muted unit-card__type">
                    {unitArchetypeLabel(unit.unitType, unit.id, unit.name)}
                  </span>
                </div>
              </div>
              <div className="unit-card__badges">
                {changedCount > 0 && (
                  <span className="chip chip--accent">изменено: {changedCount}</span>
                )}
                {PASSIVE_LABELS[unit.passiveAbility] && (
                  <span className="chip chip--passive">{PASSIVE_LABELS[unit.passiveAbility]}</span>
                )}
              </div>
            </header>

            <div className="unit-card__stats">
              {STAT_KEYS.map((stat) => {
                const param = task.editableParameters.find(
                  (item) => item.unitId === unit.id && item.stat === stat,
                );
                const value = stats[stat];
                const initialValue = unit.stats[stat];
                const delta = value - initialValue;
                const changed = Math.abs(delta) > 1e-9;
                const range = STAT_GLOBAL_RANGES[stat];
                if (!param) {
                  const derived = unit.derivedDefense && stat === "defense";
                  return (
                    <div key={stat} className="stat-row stat-row--locked">
                      <div className="stat-row__head">
                        <span className="stat-row__label">{STAT_LABELS[stat]}</span>
                        <span className="stat-row__value">{formatStatValue(stat, value)}</span>
                        <span className="muted stat-row__hint">
                          {derived
                            ? `расчётное: ${unit.derivedDefense?.unitId} DEF ${
                                (unit.derivedDefense?.offset ?? 0) >= 0 ? "+" : "−"
                              } ${Math.abs(unit.derivedDefense?.offset ?? 0)}`
                            : "заблокировано"}
                        </span>
                      </div>
                      <StatMeter
                        value={value}
                        min={range.min}
                        max={range.max}
                        initialValue={initialValue}
                        tone={changed ? "changed" : "locked"}
                      />
                    </div>
                  );
                }
                return (
                  <div
                    key={stat}
                    className={`stat-row ${changed ? "stat-row--changed" : ""}`}
                    data-changed={changed ? "true" : "false"}
                  >
                    <div className="stat-row__head">
                      <span className="stat-row__label">{STAT_LABELS[stat]}</span>
                      <span className="stat-row__value">{formatStatValue(stat, value)}</span>
                      {changed && (
                        <span
                          className={`stat-delta ${
                            delta > 0 ? "stat-delta--up" : "stat-delta--down"
                          }`}
                        >
                          {delta > 0 ? "▲ +" : "▼ −"}
                          {formatStatValue(stat, Math.abs(delta))}
                        </span>
                      )}
                    </div>
                    <StatMeter
                      value={value}
                      min={range.min}
                      max={range.max}
                      initialValue={initialValue}
                      tone={changed ? "changed" : "default"}
                    />
                    <StatControl
                      param={param}
                      value={value}
                      disabled={disabled}
                      onChange={(next) => onStatChange(task.taskId, unit.id, stat, next)}
                    />
                  </div>
                );
              })}
            </div>
          </article>
        );
      })}
    </>
  );
}

export function ParameterEditor({ tasks, disabled, onStatChange }: ParameterEditorProps) {
  const single = tasks.length === 1;
  const hasEditable = tasks.some((item) => item.task.editableParameters.length > 0);
  return (
    <section className="panel parameter-editor" aria-label="Редактор параметров">
      <header className="panel__header">
        <h2>Редактор параметров</h2>
        <span className="chip">{single ? tasks[0].task.title : `${tasks.length} подзадачи`}</span>
      </header>

      {tasks.map(({ task, config }) =>
        single ? (
          <TaskUnits
            key={task.taskId}
            task={task}
            config={config}
            disabled={disabled}
            onStatChange={onStatChange}
          />
        ) : (
          <details key={task.taskId} className="unit-section" open>
            <summary>
              <strong>{task.title}</strong>
            </summary>
            {task.description && <p className="muted">{task.description}</p>}
            <TaskUnits
              task={task}
              config={config}
              disabled={disabled}
              onStatChange={onStatChange}
            />
          </details>
        ),
      )}

      {!hasEditable && (
        <p className="muted">
          В этом задании параметры заблокированы — настройте план тестирования и запустите
          испытание.
        </p>
      )}
    </section>
  );
}
