import * as Comlink from "comlink";
import type {
  SimulationProgressEvent,
  SimulationRequest,
  SimulationResponse,
  SimulationWorkerApi,
} from "./protocol";

let remote: Comlink.Remote<SimulationWorkerApi> | null = null;

function getRemote(): Comlink.Remote<SimulationWorkerApi> {
  if (!remote) {
    const worker = new Worker(new URL("./simulation.worker.ts", import.meta.url), {
      type: "module",
    });
    remote = Comlink.wrap<SimulationWorkerApi>(worker);
  }
  return remote;
}

/** Типизированный клиент воркера симуляций (UI не работает с Worker напрямую). */
export async function runSimulationRemote(
  request: SimulationRequest,
  onProgress?: (event: SimulationProgressEvent) => void,
): Promise<SimulationResponse> {
  const proxy = Comlink.proxy((event: SimulationProgressEvent) => {
    onProgress?.(event);
  });
  return getRemote().run(request, proxy);
}

export function cancelSimulationRemote(jobId: string): void {
  void getRemote().cancel(jobId);
}
