import { getLevelById } from "@/data/levels";
import { useEffect, useState } from "react";
import { AnalyticsPanel } from "../components/AnalyticsPanel";
import { DiagnosticQuestionCard } from "../components/DiagnosticQuestionCard";
import { DiagnosticsPanel } from "../components/DiagnosticsPanel";
import { GaPanel } from "../components/GaPanel";
import { HistoryPanel } from "../components/HistoryPanel";
import { MissionBrief } from "../components/MissionBrief";
import { ParameterEditor } from "../components/ParameterEditor";
import { PatchPlan } from "../components/PatchPlan";
import { PhaseBar } from "../components/PhaseBar";
import { SimulationControls } from "../components/SimulationControls";
import { Stars } from "../components/Stars";
import { useProgressStore } from "../state/progressStore";
import { useUiStore } from "../state/uiStore";
import { useWorkspaceStore } from "../state/workspaceStore";

type MobileTab = "brief" | "params" | "simulate" | "analytics" | "history";

const MOBILE_TABS: Array<{ id: MobileTab; label: string }> = [
  { id: "brief", label: "Задание" },
  { id: "params", label: "Параметры" },
  { id: "simulate", label: "Симуляция" },
  { id: "analytics", label: "Аналитика" },
  { id: "history", label: "История" },
];

export function LevelScreen() {
  const levelId = useWorkspaceStore((state) => state.levelId);
  const activeTaskId = useWorkspaceStore((state) => state.activeTaskId);
  const configuration = useWorkspaceStore((state) => state.configuration);
  const preview = useWorkspaceStore((state) => state.preview);
  const previewStale = useWorkspaceStore((state) => state.previewStale);
  const running = useWorkspaceStore((state) => state.running);
  const error = useWorkspaceStore((state) => state.error);
  const setStat = useWorkspaceStore((state) => state.setStat);
  const resetConfiguration = useWorkspaceStore((state) => state.resetConfiguration);
  const closeLevel = useWorkspaceStore((state) => state.closeLevel);
  const clearError = useWorkspaceStore((state) => state.clearError);
  const ensureBaseline = useWorkspaceStore((state) => state.ensureBaseline);
  const phaseIndex = useWorkspaceStore((state) => state.phaseIndex);
  const progressLevels = useProgressStore((state) => state.levels);
  const navigate = useUiStore((state) => state.navigate);
  const [activeTab, setActiveTab] = useState<MobileTab>("brief");

  useEffect(() => {
    if (levelId) {
      void ensureBaseline();
    }
  }, [levelId, ensureBaseline]);

  if (!levelId) {
    return (
      <div className="level-screen">
        <p>Уровень не выбран.</p>
        <button type="button" className="button" onClick={() => navigate("campaign")}>
          К карте кампании
        </button>
      </div>
    );
  }

  const level = getLevelById(levelId);
  const tasks = level.tasks;
  const activeTask = tasks.find((item) => item.taskId === activeTaskId) ?? tasks[0];
  const evaluation = preview
    ? (preview.evaluation.tasks.find(
        (item) => item.taskId === (tasks.length > 1 ? tasks[0].taskId : activeTask.taskId),
      ) ?? null)
    : null;
  const savedStars = progressLevels[levelId]?.stars ?? 0;
  const disabled = running !== null;
  const combinedTasks = level.aggregation === "min" && tasks.length > 1;
  const stages = level.phases?.stages ?? null;
  const stageIndex = stages ? Math.min(phaseIndex, stages.length - 1) : 0;
  const showPlanning = !stages || stageIndex <= 1;
  const showTesting = !stages || stageIndex >= 2;
  const showAnalysisColumn = !stages || stageIndex >= 2;
  const tabClass = (tab: MobileTab) =>
    `mobile-section ${activeTab === tab ? "mobile-tab--active" : ""}`;
  const editorTasks = combinedTasks
    ? tasks.map((task) => ({ task, config: configuration[task.taskId] ?? {} }))
    : [{ task: activeTask, config: configuration[activeTask.taskId] ?? {} }];
  const goCampaign = () => {
    closeLevel();
    navigate("campaign");
  };

  return (
    <div className="level-screen">
      <header className="screen-header level-header">
        <div className="level-header__left">
          <button type="button" className="button button--ghost" onClick={goCampaign}>
            ← Кампания
          </button>
          <div>
            <h1>{level.title}</h1>
            <p className="muted">
              Глава {level.chapterId} · {level.customer || "Учебное задание"}
            </p>
          </div>
        </div>
        <div className="level-header__right">
          <div className="level-header__stars">
            <span className="muted">Лучший результат:</span>
            <Stars stars={savedStars} />
          </div>
          <button type="button" className="button" onClick={resetConfiguration} disabled={disabled}>
            Сбросить параметры
          </button>
        </div>
      </header>

      {stages && <PhaseBar level={level} />}

      {error && (
        <div className="error-banner" role="alert">
          <span>{error}</span>
          <button type="button" className="button button--ghost" onClick={clearError}>
            ×
          </button>
        </div>
      )}

      <div className="workspace">
        <div className="workspace__left">
          <div className={tabClass("brief")}>
            <MissionBrief
              level={level}
              task={activeTask}
              taskConfig={configuration[activeTask.taskId] ?? {}}
            />
            <DiagnosticsPanel level={level} />
          </div>
        </div>

        <div className="workspace__center">
          {showPlanning && (
            <div className={tabClass("params")}>
              <ParameterEditor tasks={editorTasks} disabled={disabled} onStatChange={setStat} />
              <PatchPlan level={level} configuration={configuration} />
              {stages && stageIndex === 1 && level.diagnosticQuestion && (
                <DiagnosticQuestionCard level={level} />
              )}
              {combinedTasks && (
                <p className="muted">
                  Подзадачи уровня редактируются в одном рабочем пространстве; итоговая оценка
                  уровня — минимальная из оценок подзадач, максимум 3 звезды.
                </p>
              )}
            </div>
          )}
          {showTesting ? (
            <div className={tabClass("simulate")}>
              <SimulationControls level={level} />
              {level.genetic && level.tasks[0].objective && <GaPanel level={level} />}
            </div>
          ) : (
            <p className="muted">Перейдите к следующему этапу, чтобы запустить испытание.</p>
          )}
        </div>

        <div className="workspace__right">
          {showAnalysisColumn ? (
            <>
              <div className={tabClass("analytics")}>
                <AnalyticsPanel task={activeTask} evaluation={evaluation} snapshot={preview} />
                {previewStale && (
                  <p className="muted">Результат устарел: параметры изменены после запуска.</p>
                )}
              </div>
              <div className={tabClass("history")}>
                <HistoryPanel />
              </div>
            </>
          ) : (
            <p className="muted">Аналитика появится после этапа планирования.</p>
          )}
        </div>
      </div>

      <nav className="mobile-tabs" aria-label="Разделы уровня">
        {MOBILE_TABS.map((tab) => (
          <button
            key={tab.id}
            type="button"
            className={`mobile-tab ${activeTab === tab.id ? "mobile-tab--active-btn" : ""}`}
            onClick={() => setActiveTab(tab.id)}
          >
            {tab.label}
          </button>
        ))}
      </nav>
    </div>
  );
}
