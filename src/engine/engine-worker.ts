/** Web Worker entry: runs the browser engine off the editor's main thread. */
import { handleEngineMessage, type EngineWorkerReply, type EngineWorkerRequest } from "./worker-protocol.ts";

interface EngineWorkerScope {
  onmessage: ((event: MessageEvent<EngineWorkerRequest>) => void) | null;
  postMessage(reply: EngineWorkerReply): void;
}

const scope = self as unknown as EngineWorkerScope;
scope.onmessage = (event) => scope.postMessage(handleEngineMessage(event.data));
