import assert from "node:assert/strict";
import test from "node:test";
import { handleEngineMessage } from "../../src/engine/worker-protocol.ts";
import { loadReference } from "./parity-helpers.ts";

test("handleEngineMessage answers with the same id", async () => {
  const { request, response } = await loadReference("single-box");
  const reply = handleEngineMessage({ id: 7, request });
  assert.equal(reply.id, 7);
  assert.equal(reply.response.ok, true);
  assert.equal((reply.response as any).engineResult.panels, response.engineResult.panels);

  const bad = structuredClone(request);
  bad.solids[0]!.size = [0, 1, 1];
  const failed = handleEngineMessage({ id: 8, request: bad });
  assert.equal(failed.id, 8);
  assert.equal(failed.response.ok, false);
  assert.equal(failed.response.error, "Box dimensions must be positive.");
});
