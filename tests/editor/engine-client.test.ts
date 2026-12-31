import assert from "node:assert/strict";
import test from "node:test";
import { createEngineClient } from "../../src/editor/engine-client.ts";
import { loadReference } from "../engine/parity-helpers.ts";

test("returns the engine's response", async () => {
  const { request, response } = await loadReference("single-box");
  assert.equal(await createEngineClient({ run: async () => response }).submit(request), response);
});

test("throws the engine's sentence when it refuses a scene", async () => {
  const { request } = await loadReference("single-box");
  const client = createEngineClient({ run: async () => ({ ok: false, error: "Too wide.", failureKind: "engine" }) });
  await assert.rejects(client.submit(request), { message: "Too wide." });
});
