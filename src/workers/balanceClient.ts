import type { GaResult } from "@/domain/balance/ga-runner";
import * as Comlink from "comlink";
import type { BalanceJobRequest, BalanceProgressEvent, BalanceWorkerApi } from "./protocol";

let remote: Comlink.Remote<BalanceWorkerApi> | null = null;

function getRemote(): Comlink.Remote<BalanceWorkerApi> {
  if (!remote) {
    const worker = new Worker(new URL("./balance.worker.ts", import.meta.url), {
      type: "module",
    });
    remote = Comlink.wrap<BalanceWorkerApi>(worker);
  }
  return remote;
}

/** Типизированный клиент воркера генетического алгоритма. */
export async function runBalanceRemote(
  request: BalanceJobRequest,
  onProgress?: (event: BalanceProgressEvent) => void,
): Promise<GaResult> {
  const proxy = Comlink.proxy((event: BalanceProgressEvent) => {
    onProgress?.(event);
  });
  return getRemote().run(request, proxy);
}

export function cancelBalanceRemote(jobId: string): void {
  void getRemote().cancel(jobId);
}
