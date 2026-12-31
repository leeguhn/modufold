/** Runs the browser engine in a Web Worker and matches replies to requests. */
import type { EngineFailure } from "../engine/index.ts";
import type { EngineWorkerReply, EngineWorkerRequest } from "../engine/worker-protocol.ts";
import type { KirigamiRequest, KirigamiResponse } from "./protocol.ts";

export const BROWSER_ENGINE_STOPPED = "The browser engine stopped unexpectedly.";

export interface WorkerLike {
  postMessage(message: EngineWorkerRequest): void;
  addEventListener(type: "message" | "error" | "messageerror", listener: (event: any) => void): void;
  terminate(): void;
}

export interface BrowserEngine {
  run(request: KirigamiRequest): Promise<KirigamiResponse | EngineFailure>;
}

interface Pending {
  resolve(response: KirigamiResponse | EngineFailure): void;
  reject(error: Error): void;
}

export function createBrowserEngine(createWorker: () => WorkerLike): BrowserEngine {
  let worker: WorkerLike | null = null;
  let nextId = 1;
  const pending = new Map<number, Pending>();

  function failAll(): void {
    worker?.terminate();
    worker = null;
    const waiting = [...pending.values()];
    pending.clear();
    for (const entry of waiting) entry.reject(new Error(BROWSER_ENGINE_STOPPED));
  }

  function ensureWorker(): WorkerLike {
    if (worker) return worker;
    const created = createWorker();
    created.addEventListener("message", (event: MessageEvent<EngineWorkerReply>) => {
      const entry = pending.get(event.data.id);
      if (!entry) return;
      pending.delete(event.data.id);
      entry.resolve(event.data.response);
    });
    const stopped = (event: Event) => {
      event.preventDefault?.();
      if (worker === created) failAll();
    };
    created.addEventListener("error", stopped);
    created.addEventListener("messageerror", stopped);
    worker = created;
    return created;
  }

  return {
    run(request) {
      const target = ensureWorker();
      const id = nextId;
      nextId += 1;
      return new Promise((resolve, reject) => {
        pending.set(id, { resolve, reject });
        target.postMessage({ id, request });
      });
    }
  };
}

export function createDefaultBrowserEngine(): BrowserEngine {
  return createBrowserEngine(() => new Worker(new URL("../engine/engine-worker.ts", import.meta.url), { type: "module" }));
}
