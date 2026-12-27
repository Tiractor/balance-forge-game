import type { LevelDefinition } from "@/schemas/level.schema";
import { currentCost, currentPatchSlots } from "../state/workspaceHelpers";
import { useWorkspaceStore } from "../state/workspaceStore";
import { TestPlanPanel } from "./TestPlanPanel";

interface SimulationControlsProps {
  level: LevelDefinition;
}

export function SimulationControls({ level }: SimulationControlsProps) {
  const running = useWorkspaceStore((state) => state.running);
  const configuration = useWorkspaceStore((state) => state.configuration);
  const preview = useWorkspaceStore((state) => state.preview);
  const previewStale = useWorkspaceStore((state) => state.previewStale);
  const runPreview = useWorkspaceStore((state) => state.runPreview);
  const submitSolution = useWorkspaceStore((state) => state.submitSolution);
  const cancelRun = useWorkspaceStore((state) => state.cancelRun);

  const disabled = running !== null;
  const cost = currentCost(level, configuration);
  const slots = currentPatchSlots(level, configuration);
  const budgetConstraint = level.tasks
    .flatMap((task) => task.constraints)
    .find((constraint) => constraint.type === "costAtMost");
  const hasTestPlan = Boolean(level.simulation.testPlan);
  const submitLabel = level.phases ? "Подтвердить выпуск" : "Сдать решение";

  return (
    <>
      {hasTestPlan && <TestPlanPanel level={level} />}
      <section className="panel simulation-panel" aria-label="Запуск испытания">
        <header className="panel__header">
          <h2>Испытание</h2>
          <span className="chip">
            C = {cost}
            {budgetConstraint && budgetConstraint.type === "costAtMost"
              ? ` / ${budgetConstraint.value}`
              : ""}
            {level.patchSlots ? ` · слоты ${slots}/${level.patchSlots.limit}` : ""}
          </span>
        </header>

        {hasTestPlan ? (
          <p className="muted">
            Итог сценария = пилотные {level.simulation.testPlan?.pilotN} симуляций + выделенные
            дополнительные. Распределение можно менять до запуска испытания.
          </p>
        ) : (
          <p className="muted">
            Предварительная проверка: {level.simulation.previewCount} симуляций · финальная оценка:{" "}
            {level.simulation.evaluationCount} симуляций
          </p>
        )}

        {preview && (
          <p className="muted">
            {previewStale
              ? "Результат устарел: параметры или распределение изменены после последнего запуска."
              : `Последний запуск: ${preview.mode === "preview" ? "проверка" : "оценка"}, seed ${preview.seedValue}.`}
          </p>
        )}

        <div className="simulation-panel__actions">
          <button
            type="button"
            className="button"
            onClick={() => void runPreview()}
            disabled={disabled}
          >
            {disabled && running?.kind === "simulation" ? "Расчёт…" : "Проверить"}
          </button>
          <button
            type="button"
            className="button button--primary"
            onClick={() => void submitSolution()}
            disabled={disabled}
          >
            {submitLabel}
          </button>
          {disabled && (
            <button type="button" className="button button--ghost" onClick={cancelRun}>
              Отменить
            </button>
          )}
        </div>
      </section>
    </>
  );
}
