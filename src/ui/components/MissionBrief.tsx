import { trackEvent } from "@/data/analytics/analytics-sink";
import { computeTaskCost } from "@/domain/evaluator/configuration";
import type { TaskConfiguration } from "@/domain/simulation/scenarios";
import type { LevelDefinition, TaskDefinition } from "@/schemas/level.schema";

interface MissionBriefProps {
  level: LevelDefinition;
  task: TaskDefinition;
  taskConfig: TaskConfiguration;
}

const TIER_LABELS: Record<"one" | "two" | "three", string> = {
  one: "1★",
  two: "2★",
  three: "3★",
};

export function MissionBrief({ level, task, taskConfig }: MissionBriefProps) {
  const cost = computeTaskCost(task, taskConfig);
  return (
    <section className="panel mission-brief" aria-label="Описание задания">
      <header className="panel__header">
        <div>
          <h2>{level.title}</h2>
          {level.customer && <p className="muted">Заказчик: {level.customer}</p>}
        </div>
        {level.estimatedMinutes && <span className="chip">~{level.estimatedMinutes} мин</span>}
      </header>

      {level.projectContext && (
        <div className="brief-block brief-context">
          <h3>Project Context — контекст проекта</h3>
          <p>{level.projectContext}</p>
        </div>
      )}

      {level.tasks.length > 1 && task.description && (
        <div className="brief-block">
          <h3>{task.title}</h3>
          <p>{task.description}</p>
        </div>
      )}

      <div className="brief-block">
        <h3>Задача</h3>
        <p>{level.description}</p>
        {level.problem && <p className="muted">{level.problem}</p>}
      </div>

      <div className="brief-block">
        <h3>Требования к результату</h3>
        <ul className="check-list">
          {(["one", "two", "three"] as const).map((tier) =>
            task.starConditions[tier].map((check) => (
              <li key={`${tier}-${check.label}`}>
                <span className="tier-badge">{TIER_LABELS[tier]}</span>
                <span>{check.label}</span>
              </li>
            )),
          )}
        </ul>
      </div>

      {task.constraints.length > 0 && (
        <div className="brief-block">
          <h3>Ограничения</h3>
          <ul className="check-list">
            {task.constraints.map((constraint) => (
              <li key={`${constraint.type}-${constraint.label}`}>
                <span className="tier-badge tier-badge--warn">!</span>
                <span>
                  {constraint.label}
                  {constraint.type === "costAtMost" && ` — сейчас C = ${cost}`}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="brief-block">
        <h3>Стоимость изменений</h3>
        <p>
          C = <strong>{cost}</strong>
          <span className="muted"> (Σ |Δ| / шаг по редактируемым параметрам)</span>
        </p>
      </div>

      {level.tutorialText && (
        <details
          className="brief-block tutorial"
          onToggle={(event) => {
            if (event.currentTarget.open) {
              trackEvent("hint_used", { type: "tutorial" }, level.levelId);
            }
          }}
        >
          <summary>Подсказка</summary>
          <p>{level.tutorialText}</p>
        </details>
      )}
    </section>
  );
}
