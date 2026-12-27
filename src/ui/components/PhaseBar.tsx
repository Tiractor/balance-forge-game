import type { LevelDefinition } from "@/schemas/level.schema";
import { isPhaseRequirementMet, useWorkspaceStore } from "../state/workspaceStore";

export function PhaseBar({ level }: { level: LevelDefinition }) {
  const stages = level.phases?.stages;
  const phaseIndex = useWorkspaceStore((state) => state.phaseIndex);
  const setPhase = useWorkspaceStore((state) => state.setPhase);
  const running = useWorkspaceStore((state) => state.running);
  const viewed = useWorkspaceStore((state) => state.viewedDiagnostics);
  const answer = useWorkspaceStore((state) => state.diagnosticAnswer);
  const preview = useWorkspaceStore((state) => state.preview);
  const previewStale = useWorkspaceStore((state) => state.previewStale);
  const configuration = useWorkspaceStore((state) => state.configuration);

  if (!stages) {
    return null;
  }
  const context = {
    viewedDiagnostics: viewed,
    diagnosticAnswer: answer,
    preview,
    previewStale,
    configuration,
  };
  const activeStage = stages[Math.min(phaseIndex, stages.length - 1)];
  return (
    <div className="phase-bar-block">
      <nav className="phase-bar" aria-label="Этапы задания">
        {stages.map((stage, index) => {
          const active = index === phaseIndex;
          const reachable = index <= phaseIndex || isPhaseRequirementMet(level, index, context);
          return (
            <button
              key={stage.id}
              type="button"
              className={`phase-step ${active ? "phase-step--active" : ""}`}
              disabled={running !== null || !reachable}
              aria-current={active ? "step" : undefined}
              onClick={() => setPhase(index)}
            >
              {stage.title}
            </button>
          );
        })}
      </nav>
      {activeStage?.description && (
        <p className="muted phase-bar__description">{activeStage.description}</p>
      )}
    </div>
  );
}
