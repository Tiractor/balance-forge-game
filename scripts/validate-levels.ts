import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { LEVELS } from "@/data/levels";
import { describeAvailableMetrics } from "@/domain/evaluator/metrics";
import { type CheckDefinition, type TaskDefinition, levelSchema } from "@/schemas/level.schema";

const levelsDir = resolve(process.cwd(), "src", "data", "levels");

function collectChecks(task: TaskDefinition): CheckDefinition[] {
  return [
    ...task.constraints,
    ...task.starConditions.one,
    ...task.starConditions.two,
    ...task.starConditions.three,
  ];
}

function checkMetrics(check: CheckDefinition): string[] {
  switch (check.type) {
    case "range":
    case "atLeast":
    case "atMost":
    case "equals":
      return [check.metric];
    case "allInRange":
    case "maxDifference":
    case "strictlyDescending":
      return check.metrics;
    default:
      return [];
  }
}

function main(): void {
  const files = readdirSync(levelsDir)
    .filter((name) => name.endsWith(".json"))
    .sort();
  if (files.length !== 10) {
    throw new Error(`Ожидалось 10 JSON уровней, найдено ${files.length}`);
  }

  const errors: string[] = [];

  for (const file of files) {
    const path = join(levelsDir, file);
    if (!existsSync(path)) {
      errors.push(`Нет файла ${file}`);
      continue;
    }
    const raw: unknown = JSON.parse(readFileSync(path, "utf8"));
    const parsed = levelSchema.safeParse(raw);
    if (!parsed.success) {
      for (const issue of parsed.error.issues) {
        errors.push(`${file}: ${issue.path.join(".")} — ${issue.message}`);
      }
      continue;
    }
    const level = parsed.data;
    if (!file.startsWith(level.levelId)) {
      errors.push(`${file}: levelId "${level.levelId}" не совпадает с именем файла`);
    }
    for (const task of level.tasks) {
      const available = new Set(describeAvailableMetrics(task));
      for (const check of collectChecks(task)) {
        for (const metricName of checkMetrics(check)) {
          if (!available.has(metricName)) {
            errors.push(
              `${level.levelId}/${task.taskId}: метрика "${metricName}" в проверке "${check.label}" не существует`,
            );
          }
        }
      }
    }
  }

  if (LEVELS.length !== 10) {
    errors.push(`В LEVELS должно быть 10 уровней (сейчас ${LEVELS.length})`);
  }
  const ids = new Set(LEVELS.map((level) => level.levelId));
  if (ids.size !== LEVELS.length) {
    errors.push("levelId уровней должны быть уникальны");
  }

  if (errors.length > 0) {
    console.error("Валидация уровней не пройдена:");
    for (const error of errors) {
      console.error(` - ${error}`);
    }
    process.exitCode = 1;
    return;
  }
  console.log(`ОК: ${LEVELS.length} уровней прошли Zod-валидацию и проверку метрик.`);
  for (const level of LEVELS) {
    const tasks = level.tasks.map((task) => task.taskId).join(", ");
    console.log(
      `  ${level.levelId} [глава ${level.chapterId}] ${level.title} — задач: ${level.tasks.length} (${tasks})`,
    );
  }
}

main();
