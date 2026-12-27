import type { LevelDefinition } from "@/schemas/level.schema";
import { useWorkspaceStore } from "../state/workspaceStore";

export function DiagnosticQuestionCard({ level }: { level: LevelDefinition }) {
  const question = level.diagnosticQuestion;
  const answer = useWorkspaceStore((state) => state.diagnosticAnswer);
  const running = useWorkspaceStore((state) => state.running);
  const setAnswer = useWorkspaceStore((state) => state.setDiagnosticAnswer);

  if (!question) {
    return null;
  }
  const hasCorrect = question.correctOptionId !== undefined;
  const isCorrect = hasCorrect && answer !== null && answer === question.correctOptionId;
  const isWrong = hasCorrect && answer !== null && answer !== question.correctOptionId;

  return (
    <section className="panel diagnostic-question" aria-label="Диагностический вопрос">
      <header className="panel__header">
        <h2>{hasCorrect ? "Диагностический вопрос" : "Гипотеза"}</h2>
        {answer !== null && (
          <span
            className={`chip ${hasCorrect ? (isCorrect ? "chip--accent" : "chip--danger") : ""}`}
          >
            {hasCorrect ? (isCorrect ? "ответ принят" : "есть подсказка") : "выбрано"}
          </span>
        )}
      </header>
      <p>{question.prompt}</p>
      <fieldset className="diagnostic-question__options">
        <legend className="muted">Варианты ответа</legend>
        {question.options.map((option) => (
          <button
            key={option.id}
            type="button"
            className={`button ${answer === option.id ? "button--primary" : ""}`}
            disabled={running !== null}
            onClick={() => setAnswer(option.id)}
          >
            {option.label}
          </button>
        ))}
      </fieldset>
      {isCorrect && question.correctFeedback && (
        <p className="results-note results-note--pass">{question.correctFeedback}</p>
      )}
      {isWrong && question.incorrectFeedback && (
        <p className="results-note results-note--fail">{question.incorrectFeedback}</p>
      )}
      {answer !== null && !hasCorrect && (
        <p className="muted">
          Гипотеза сохранена в аналитике и подсвечивает выбранный вариант. Её можно изменить до
          финальной отправки.
        </p>
      )}
    </section>
  );
}
