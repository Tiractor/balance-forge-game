import { runSimulationJob } from "@/domain/simulation/engine";
import { seed } from "@/domain/types/brands";
import * as Comlink from "comlink";
import type { SimulationProgressEvent, SimulationRequest, SimulationWorkerApi } from "./protocol";

const cancelled = new Set<string>();

/**
 * Воркер симуляций. Прогресс передаётся батчами (каждые 250 симуляций).
 * Отмена: сообщение обрабатывается по завершении синхронного расчёта,
 * после чего результат отбрасывается (промежуточный результат не считается оценкой).
 */
const api: SimulationWorkerApi = {
  async run(request: SimulationRequest, onProgress) {
    if (cancelled.delete(request.jobId)) {
      throw new Error("cancelled");
    }
    const results = runSimulationJob(request.scenarios, {
      levelId: request.levelId,
      seed: seed(request.seed),
      rRange: [request.rRange[0], request.rRange[1]],
      simulations: request.simulations,
      batchSize: 250,
      onProgress: (done, total) => {
        const event: SimulationProgressEvent = { jobId: request.jobId, done, total };
        void onProgress(event);
      },
    });
    if (cancelled.has(request.jobId)) {
      cancelled.delete(request.jobId);
      throw new Error("cancelled");
    }
    return { jobId: request.jobId, results };
  },
  cancel(jobId: string) {
    cancelled.add(jobId);
  },
};

Comlink.expose(api);
