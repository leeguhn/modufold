/** Sends each request to the geometry engine and turns a refused scene into an error. */
import { createDefaultBrowserEngine, type BrowserEngine } from "./browser-engine.ts";
import type { KirigamiRequest, KirigamiResponse } from "./protocol.ts";

export interface EngineClient {
  submit(request: KirigamiRequest): Promise<KirigamiResponse>;
}

export function createEngineClient(engine: BrowserEngine = createDefaultBrowserEngine()): EngineClient {
  return {
    async submit(request) {
      const response = await engine.run(request);
      if (!response.ok) throw new Error(response.error ?? "The engine rejected the request.");
      return response;
    }
  };
}
