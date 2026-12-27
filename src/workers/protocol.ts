import type { GaProgress, GaRequest, GaResult } from "@/domain/balance/ga-runner";
import type { JobScenario, SimulationJobResults } from "@/domain/simulation/engine";

export interface SimulationRequest {
  jobId: string;
  levelId: string;
  seed: number;
  rRange: [number, number];
  simulations: number;
  scenarios: JobScenario[];
}

export interface SimulationProgressEvent {
  jobId: string;
  done: number;
  total: number;
}

export interface SimulationResponse {
  jobId: string;
  results: SimulationJobResults;
}

export type SimulationProgressCallback = (event: SimulationProgressEvent) => void;

export interface SimulationWorkerApi {
  run(
    request: SimulationRequest,
    onProgress: SimulationProgressCallback,
  ): Promise<SimulationResponse>;
  cancel(jobId: string): void;
}

export interface BalanceJobRequest extends GaRequest {
  jobId: string;
}

export interface BalanceProgressEvent extends GaProgress {
  jobId: string;
}

export type BalanceProgressCallback = (event: BalanceProgressEvent) => void;

export interface BalanceWorkerApi {
  run(request: BalanceJobRequest, onProgress: BalanceProgressCallback): Promise<GaResult>;
  cancel(jobId: string): void;
}
