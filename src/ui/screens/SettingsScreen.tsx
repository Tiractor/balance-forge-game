import { listAnalyticsEvents } from "@/data/repositories/analyticsRepository";
import { listExperimentRecords } from "@/data/repositories/experimentRepository";
import {
  analyticsToCsv,
  analyticsToJson,
  experimentsToCsv,
  experimentsToJson,
  parseProgressImport,
  progressExportToJson,
} from "@/data/services/exportService";
import { type ChangeEvent, useState } from "react";
import { useProgressStore } from "../state/progressStore";
import { useSettingsStore } from "../state/settingsStore";
import { useUiStore } from "../state/uiStore";
import { downloadText } from "../utils/download";

export function SettingsScreen() {
  const player = useProgressStore((state) => state.player);
  const levels = useProgressStore((state) => state.levels);
  const unlockFullVersion = useProgressStore((state) => state.unlockFullVersion);
  const resetProgress = useProgressStore((state) => state.resetProgress);
  const importProgress = useProgressStore((state) => state.importProgress);
  const reviewerMode = useSettingsStore((state) => state.reviewerMode);
  const setReviewerMode = useSettingsStore((state) => state.setReviewerMode);
  const navigate = useUiStore((state) => state.navigate);
  const [message, setMessage] = useState<string | null>(null);

  const exportExperimentsJson = async () => {
    try {
      const records = await listExperimentRecords();
      downloadText(
        "balance-forge-experiments.json",
        experimentsToJson(records),
        "application/json",
      );
      setMessage(`История экспериментов экспортирована (${records.length} записей).`);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : String(error));
    }
  };

  const exportExperimentsCsv = async () => {
    try {
      const records = await listExperimentRecords();
      downloadText("balance-forge-experiments.csv", experimentsToCsv(records), "text/csv");
      setMessage(`Таблица статистики экспортирована (${records.length} записей).`);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : String(error));
    }
  };

  const exportCampaign = () => {
    downloadText(
      "balance-forge-progress.json",
      progressExportToJson(player, levels),
      "application/json",
    );
    setMessage("Прогресс кампании экспортирован в JSON (версия схемы 2).");
  };

  const exportAnalyticsJson = async () => {
    try {
      const events = await listAnalyticsEvents();
      downloadText("balance-forge-analytics.json", analyticsToJson(events), "application/json");
      setMessage(`Аналитика экспортирована (${events.length} событий).`);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : String(error));
    }
  };

  const exportAnalyticsCsv = async () => {
    try {
      const events = await listAnalyticsEvents();
      downloadText("balance-forge-analytics.csv", analyticsToCsv(events), "text/csv");
      setMessage(`Аналитика экспортирована в CSV (${events.length} событий).`);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : String(error));
    }
  };

  const handleImportFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = parseProgressImport(text);
      await importProgress(parsed.player, parsed.levels);
      setMessage("Прогресс импортирован и прошёл Zod-валидацию.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : String(error));
    }
    event.target.value = "";
  };

  const handleReset = async () => {
    if (window.confirm("Сбросить весь прогресс, историю экспериментов и достижения?")) {
      await resetProgress();
      setMessage("Прогресс сброшен.");
    }
  };

  return (
    <div className="settings-screen">
      <header className="screen-header level-header">
        <div className="level-header__left">
          <button type="button" className="button button--ghost" onClick={() => navigate("home")}>
            ← Главная
          </button>
          <div>
            <h1>Настройки</h1>
            <p className="muted">Локальные данные и экспорт результатов исследования</p>
          </div>
        </div>
      </header>

      {message && <output className="settings-message">{message}</output>}

      <section className="panel settings-block">
        <h2>Режим проверяющего</h2>
        <p className="muted">
          Reviewer mode открывает все уровни и полную версию без демо-разблокировки — для проверки и
          демонстрации.
        </p>
        <label className="checkbox-label">
          <input
            type="checkbox"
            checked={reviewerMode}
            onChange={(event) => setReviewerMode(event.target.checked)}
          />
          Включить режим проверяющего (reviewer mode)
        </label>
      </section>

      <section className="panel settings-block">
        <h2>Полная версия</h2>
        <p className="muted">
          Статус:{" "}
          {player.fullVersionUnlocked ? "активирована" : "демо-режим (уровни 1–3 бесплатно)"}.
        </p>
        {!player.fullVersionUnlocked && (
          <button
            type="button"
            className="button button--primary"
            onClick={() => void unlockFullVersion()}
          >
            Активировать полную версию (демо)
          </button>
        )}
      </section>

      <section className="panel settings-block">
        <h2>Экспорт данных</h2>
        <div className="settings-actions">
          <button type="button" className="button" onClick={() => void exportExperimentsJson()}>
            История экспериментов (JSON)
          </button>
          <button type="button" className="button" onClick={() => void exportExperimentsCsv()}>
            Таблица статистики (CSV)
          </button>
          <button type="button" className="button" onClick={exportCampaign}>
            Прогресс кампании (JSON)
          </button>
        </div>
        <p className="muted">
          События локальной аналитики не входят в экспорт прогресса и выгружаются отдельно.
        </p>
        <div className="settings-actions">
          <button type="button" className="button" onClick={() => void exportAnalyticsJson()}>
            Аналитика (JSON)
          </button>
          <button type="button" className="button" onClick={() => void exportAnalyticsCsv()}>
            Аналитика (CSV)
          </button>
        </div>
      </section>

      <section className="panel settings-block">
        <h2>Импорт прогресса</h2>
        <p className="muted">Импортируемый файл проверяется Zod-схемой перед применением.</p>
        <input
          type="file"
          accept="application/json,.json"
          onChange={(event) => void handleImportFile(event)}
        />
      </section>

      <section className="panel settings-block">
        <h2>Сброс прогресса</h2>
        <button type="button" className="button button--danger" onClick={() => void handleReset()}>
          Сбросить весь прогресс
        </button>
      </section>
    </div>
  );
}
