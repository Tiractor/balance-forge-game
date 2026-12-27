import { runGaForTask } from "@/domain/balance/ga-runner";
import * as Comlink from "comlink";
import type { BalanceJobRequest, BalanceWorkerApi } from "./protocol";

const cancelled = new Set<string>();

/** Воркер автоматической балансировки (уровень 9). */
const api: BalanceWorkerApi = {
  async run(request: BalanceJobRequest, onProgress) {
    if (cancelled.delete(request.jobId)) {
      throw new Error("cancelled");
    }
    const result = runGaForTask(
      {
        levelId: request.levelId,
        task: request.task,
        initialConfiguration: request.initialConfiguration,
        simulation: request.simulation,
        genetic: request.genetic,
      },
      (progress) => {
        void onProgress({ ...progress, jobId: request.jobId });
      },
    );
    if (cancelled.has(request.jobId)) {
      cancelled.delete(request.jobId);
      throw new Error("cancelled");
    }
    return result;
  },
  cancel(jobId: string) {
    cancelled.add(jobId);
  },
};

Comlink.expose(api);
