import { trackEvent } from "@/data/analytics/analytics-sink";
import type { LevelDefinition } from "@/schemas/level.schema";
import { useState } from "react";
import { useWorkspaceStore } from "../state/workspaceStore";
import { CombatLogModal } from "./CombatLogModal";
import { DiagnosticQuestionCard } from "./DiagnosticQuestionCard";
import { MaterialContent } from "./DiagnosticsContent";

export function DiagnosticsPanel({ level }: { level: LevelDefinition }) {
  const baseline = useWorkspaceStore((state) => state.baseline);
  const configuration = useWorkspaceStore((state) => state.configuration);
  const viewed = useWorkspaceStore((state) => state.viewedDiagnostics);
  const markViewed = useWorkspaceStore((state) => state.markDiagnosticViewed);
  const [expanded, setExpanded] = useState<string[]>([]);
  const [logScenario, setLogScenario] = useState<string | null>(null);

  if (level.diagnostics.length === 0 && !level.diagnosticQuestion) {
    return null;
  }

  const toggle = (materialId: string) => {
    setExpanded((current) =>
      current.includes(materialId)
        ? current.filter((id) => id !== materialId)
        : [...current, materialId],
    );
    markViewed(materialId);
  };

  const logTask = level.tasks[0];

  return (
    <section className="panel diagnostics-panel" aria-label="Диагностические материалы">
      <header className="panel__header">
        <h2>Диагностика</h2>
        <span className="chip">
          {viewed.length} / {level.diagnostics.length} изучено
        </span>
      </header>
      {level.diagnostics.map((material) => {
        const open = expanded.includes(material.id);
        const isViewed = viewed.includes(material.id);
        return (
          <article key={material.id} className="diagnostic-card">
            <button
              type="button"
              className="diagnostic-card__toggle"
              aria-expanded={open}
              onClick={() => toggle(material.id)}
            >
              <span className="diagnostic-card__title">
                {material.title}
                {isViewed && <span className="chip chip--accent">изучено</span>}
              </span>
              <span className="muted">{open ? "свернуть" : "открыть"}</span>
            </button>
            {open && (
              <div className="diagnostic-card__body">
                {material.description && <p className="muted">{material.description}</p>}
                <MaterialContent
                  level={level}
                  material={material}
                  snapshot={baseline}
                  configuration={configuration}
                />
                {material.kind === "combat-log" && (
                  <button
                    type="button"
                    className="button"
                    onClick={() => {
                      setLogScenario(material.scenarioIds?.[0] ?? "main");
                      trackEvent("hint_used", { type: "combat-log" }, level.levelId);
                    }}
                  >
                    Открыть журнал боя (simIndex = 0)
                  </button>
                )}
              </div>
            )}
          </article>
        );
      })}
      {logScenario !== null && baseline && (
        <CombatLogModal
          level={level}
          task={logTask}
          config={baseline.configuration[logTask.taskId] ?? configuration[logTask.taskId] ?? {}}
          scenarioId={logScenario}
          onClose={() => setLogScenario(null)}
        />
      )}
      <DiagnosticQuestionCard level={level} />
    </section>
  );
}
