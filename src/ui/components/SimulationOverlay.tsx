import { useWorkspaceStore } from "../state/workspaceStore";

/** Модальное окно выполнения расчёта с прогрессом и отменой (GDD §8.7). */
export function SimulationOverlay() {
  const running = useWorkspaceStore((state) => state.running);
  const progress = useWorkspaceStore((state) => state.progress);
  const ga = useWorkspaceStore((state) => state.ga);
  const cancelRun = useWorkspaceStore((state) => state.cancelRun);

  if (!running) {
    return null;
  }
  const total = Math.max(1, progress.total);
  const percent = Math.min(100, Math.round((progress.done / total) * 100));
  const isGa = running.kind === "ga";

  return (
    <dialog open className="modal-overlay" aria-label="Выполнение расчёта">
      <div className="modal modal--small">
        <h2>{isGa ? "Автоматическая балансировка" : "Симуляция сражений"}</h2>
        <p className="muted">
          {isGa
            ? ga.progress
              ? `Поколение ${ga.progress.generation}: лучшее J = ${ga.progress.best.toFixed(4)}`
              : "Инициализация популяции…"
            : "Серия симуляций выполняется в фоновом потоке…"}
        </p>
        <progress
          className="progress"
          max={total}
          value={progress.done}
          aria-label="Прогресс расчёта"
        />
        <p className="progress__label">
          {progress.done} / {progress.total || "…"} ({percent}%)
        </p>
        <div className="modal__actions">
          <button type="button" className="button button--danger" onClick={cancelRun}>
            Отменить расчёт
          </button>
        </div>
      </div>
    </dialog>
  );
}
