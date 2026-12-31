/** Messages between the editor and the engine's Web Worker. */
import type { KirigamiRequest, KirigamiResponse } from "../editor/protocol.ts";
import { runKirigamiEngine, type EngineFailure } from "./engine.ts";

export interface EngineWorkerRequest {
  id: number;
  request: KirigamiRequest;
}

export interface EngineWorkerReply {
  id: number;
  response: KirigamiResponse | EngineFailure;
}

/** Runs one request; `runKirigamiEngine` reports failures instead of throwing. */
export function handleEngineMessage(message: EngineWorkerRequest): EngineWorkerReply {
  return { id: message.id, response: runKirigamiEngine(message.request) };
}
