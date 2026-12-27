import type { CheckDefinition, TaskDefinition } from "@/schemas/level.schema";
import type { TaskEvaluation } from "./evaluator";

export interface Recommendation {
  label: string;
  hint: string;
  tier: "blocking" | "one" | "two" | "three";
}

/**
 * Общие диагностические рекомендации по типу проверки/метрике (LDD v0.3.12).
 * Тексты описывают направление анализа и не раскрывают точные оптимальные значения.
 */
export function defaultRecommendation(check: CheckDefinition): string {
  switch (check.type) {
    case "patchSlotsAtMost":
      return "Сократите число изменённых характеристик: верните лишние параметры к исходным значениям.";
    case "costAtMost":
    case "costWithinReference":
      return "Уменьшите объём изменений: поищите более дешёвую комбинацию параметров.";
    case "objectiveWithinReference":
      return "Улучшите целевую функцию: приблизьте Win Rate и длительность боя к целевым значениям и снизьте стоимость.";
    case "unitStatGreater":
    case "unitStatAtLeast":
      return "Проверьте ролевые характеристики классов: сохраните различия между ролями.";
    case "maxDifference":
      return "Разброс между показателями велик: проверьте крайние значения и выровняйте их.";
    case "strictlyDescending":
      return "Порядок сложности нарушен: сравните соседние столкновения и проверьте их характеристики.";
    case "range":
    case "atLeast":
    case "atMost":
    case "equals": {
      const metric = check.metric;
      if (metric.endsWith("ciWidth")) {
        return "Доверительный интервал слишком широк: увеличьте выборку или перераспределите бюджет тестирования.";
      }
      if (metric.endsWith("totalSimulations")) {
        return "Итоговая выборка сценария недостаточна: выделите больше симуляций на этот сценарий.";
      }
      if (metric.endsWith("dr") || metric === "maxDr") {
        return "Слишком много ничьих: проверьте, не затягиваются ли бои до лимита раундов.";
      }
      if (metric.endsWith("wr")) {
        return "Win Rate вне целевого диапазона: проверьте атакующие и защитные характеристики участников.";
      }
      if (metric.endsWith("averageTtk") || metric.endsWith("averageHitsToDefeat")) {
        return "Время уничтожения цели вне диапазона: проверьте атаку атакующего и защиту цели.";
      }
      if (metric.endsWith("averageRounds")) {
        return "Длительность боя вне диапазона: проверьте живучесть (HP/DEF) и урон сторон.";
      }
      if (metric.endsWith("averageDamage")) {
        return "Средний урон вне диапазона: проверьте атаку атакующего и защиту цели.";
      }
      if (metric === "patchSlots") {
        return "Превышен лимит изменённых характеристик: сократите Patch Plan.";
      }
      if (metric === "gaCompleted" || metric === "gaValidated" || metric === "manualValidated") {
        return "Для оценки уровня 9 нужны сохранённая ручная конфигурация, завершённый GA и валидация обеих конфигураций.";
      }
      if (metric === "solutionSelected") {
        return "Выберите итоговую конфигурацию (ручную или автоматическую) перед отправкой.";
      }
      return "Условие не выполнено: проанализируйте показатель и повторите испытание.";
    }
    case "allInRange": {
      const first = check.metrics[0] ?? "";
      if (first.startsWith("classWr.")) {
        return "Средний Win Rate классов вне диапазона: найдите класс с наибольшим отклонением и проверьте его характеристики.";
      }
      if (first.startsWith("pairWr.")) {
        return "Отдельные противостояния выходят за границы: проверьте пары с наибольшим отклонением.";
      }
      return "Показатели выходят за допустимый диапазон: проверьте крайние значения.";
    }
  }
}

/**
 * Собирает рекомендации по невыполненным условиям (ограничения и звёзды).
 * Использует diagnosticHint из JSON уровня, иначе — общий шаблон по типу метрики.
 */
export function buildRecommendations(
  task: TaskDefinition,
  evaluation: TaskEvaluation,
): Recommendation[] {
  const definitions = [
    ...task.constraints,
    ...task.starConditions.one,
    ...task.starConditions.two,
    ...task.starConditions.three,
  ];
  const recommendations: Recommendation[] = [];
  evaluation.blocking.forEach((checkResult, index) => {
    if (checkResult.passed) {
      return;
    }
    const definition = definitions[index];
    const hint =
      checkResult.hint ??
      (definition ? defaultRecommendation(definition) : "Ограничение нарушено.");
    recommendations.push({ label: checkResult.label, hint, tier: "blocking" });
  });
  const offset = task.constraints.length;
  evaluation.checks.forEach((checkResult, index) => {
    if (checkResult.passed) {
      return;
    }
    const definition = definitions[offset + index];
    const hint =
      checkResult.hint ??
      (definition ? defaultRecommendation(definition) : "Условие не выполнено.");
    recommendations.push({ label: checkResult.label, hint, tier: checkResult.tier });
  });
  return recommendations;
}
