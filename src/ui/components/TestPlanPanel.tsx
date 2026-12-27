import {
  remainingCredits,
  spentCredits,
  totalSimulationsFor,
  validateAllocation,
} from "@/domain/evaluator/test-plan";
import type { LevelDefinition } from "@/schemas/level.schema";
import { useWorkspaceStore } from "../state/workspaceStore";

const PRIORITY_LABELS: Record<string, string> = {
  critical: "Critical",
  normal: "Normal",
  low: "Low",
};

export function TestPlanPanel({ level }: { level: LevelDefinition }) {
  const plan = level.simulation.testPlan;
  const allocation = useWorkspaceStore((state) => state.testAllocation);
  const baseline = useWorkspaceStore((state) => state.baseline);
  const running = useWorkspaceStore((state) => state.running);
  const adjust = useWorkspaceStore((state) => state.adjustTestAllocation);
  const reset = useWorkspaceStore((state) => state.resetTestAllocation);

  if (!plan) {
    return null;
  }
  const errors = validateAllocation(plan, allocation);
  const spent = spentCredits(plan, allocation);
  const remaining = remainingCredits(plan, allocation);
  const taskId = level.tasks[0].taskId;

  return (
    <section className="panel test-plan-panel" aria-label="Test Plan">
      <header className="panel__header">
        <h2>Test Plan — распределение QA Credits</h2>
        <span className="chip">
          {spent} / {plan.budget} QA Credits
        </span>
      </header>
      <p className="muted">
        Шаг распределения: {plan.allocationStep}. Минимум дополнительных симуляций на сценарий:{" "}
        {plan.minAdditional}. Итоговая выборка сценария: не менее {plan.minTotalSample}.
      </p>
      {plan.scenarios.map((scenario) => {
        const additional = allocation[scenario.id] ?? plan.minAdditional;
        const total = totalSimulationsFor(plan, allocation, scenario.id);
        const pilotOutcome = baseline?.results[taskId]?.[scenario.id]?.result;
        const ciWidth = pilotOutcome
          ? pilotOutcome.confidenceIntervalUpper - pilotOutcome.confidenceIntervalLower
          : undefined;
        return (
          <div key={scenario.id} className="test-plan-row">
            <div className="test-plan-row__info">
              <strong>{scenario.label}</strong>{" "}
              <span className="chip">
                {PRIORITY_LABELS[scenario.priority] ?? scenario.priority}
              </span>
              <p className="muted">
                Пилот N = {plan.pilotN} · Итоговая выборка: {total} · Дополнительно: {additional}
              </p>
              {pilotOutcome && ciWidth !== undefined && (
                <p className="muted">
                  Пилот: WR {(pilotOutcome.winRate * 100).toFixed(1)}% · CI{" "}
                  {(ciWidth * 100).toFixed(1)} п.п.
                </p>
              )}
            </div>
            <div className="test-plan-row__controls">
              <button
                type="button"
                className="stepper"
                disabled={running !== null || additional <= plan.minAdditional}
                onClick={() => adjust(scenario.id, -1)}
                aria-label={`Уменьшить выборку ${scenario.label}`}
              >
                −
              </button>
              <span className="test-plan-row__value">{additional}</span>
              <button
                type="button"
                className="stepper"
                disabled={running !== null || remaining < plan.allocationStep}
                onClick={() => adjust(scenario.id, 1)}
                aria-label={`Увеличить выборку ${scenario.label}`}
              >
                +
              </button>
            </div>
          </div>
        );
      })}
      <div className="simulation-panel__actions">
        <button
          type="button"
          className="button button--ghost"
          onClick={reset}
          disabled={running !== null}
        >
          Сбросить распределение
        </button>
        <span className="muted">Осталось QA Credits: {remaining}</span>
      </div>
      {errors.length > 0 && <p className="results-note results-note--fail">{errors[0]}</p>}
    </section>
  );
}
