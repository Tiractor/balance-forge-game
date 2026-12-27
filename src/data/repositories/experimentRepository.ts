import { type ExperimentRecord, experimentRecordSchema } from "@/schemas/progress.schema";
import { db } from "./db";

export async function saveExperimentRecord(record: ExperimentRecord): Promise<void> {
  await db.experiments.put(experimentRecordSchema.parse(record));
}

export async function listExperimentRecords(levelId?: string): Promise<ExperimentRecord[]> {
  const rows = levelId
    ? await db.experiments.where("levelId").equals(levelId).toArray()
    : await db.experiments.toArray();
  return rows.sort((left, right) => left.timestamp - right.timestamp);
}
