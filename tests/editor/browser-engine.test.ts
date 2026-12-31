import assert from "node:assert/strict";
import test from "node:test";
import type { KirigamiRequest, KirigamiResponse } from "../../src/editor/protocol.ts";
import { BROWSER_ENGINE_STOPPED, createBrowserEngine, type WorkerLike } from "../../src/editor/browser-engine.ts";
import type { EngineWorkerRequest } from "../../src/engine/worker-protocol.ts";

class FakeWorker implements WorkerLike {
  posted: EngineWorkerRequest[] = [];
  terminated = false;
  listeners: Record<string, Array<(event: any) => void>> = {};
  postMessage(message: EngineWorkerRequest): void { this.posted.push(message); }
  addEventListener(type: "message" | "error" | "messageerror", listener: (event: any) => void): void {
    (this.listeners[type] ??= []).push(listener);
  }
  terminate(): void { this.terminated = true; }
  fire(type: "message" | "error" | "messageerror", event: unknown): void { for (const l of this.listeners[type] ?? []) l(event); }
  reply(id: number, response: KirigamiResponse): void { this.fire("message", { data: { id, response } }); }
}

const request = (id: string): KirigamiRequest => ({ protocolVersion: "0.1", units: "millimeters", solids: [], cuts: [], engine: { requestTag: id } } as any);
const answer = (message: string): KirigamiResponse => ({ ok: true, message });

function setup() {
  const workers: FakeWorker[] = [];
  const engine = createBrowserEngine(() => { const w = new FakeWorker(); workers.push(w); return w; });
  return { engine, workers };
}

test("creates the worker lazily, once", async () => {
  const { engine, workers } = setup();
  assert.equal(workers.length, 0);
  const a = engine.run(request("a"));
  const b = engine.run(request("b"));
  assert.equal(workers.length, 1);
  for (const m of workers[0]!.posted) workers[0]!.reply(m.id, answer(String(m.id)));
  await Promise.all([a, b]);
  assert.equal(workers.length, 1);
});

test("matches replies to requests by id", async () => {
  const { engine, workers } = setup();
  const a = engine.run(request("a"));
  const b = engine.run(request("b"));
  const [ma, mb] = workers[0]!.posted;
  workers[0]!.reply(mb!.id, answer("B"));
  workers[0]!.reply(ma!.id, answer("A"));
  assert.equal((await a).message, "A");
  assert.equal((await b).message, "B");
});

test("rejects pending requests when the worker fails, then starts a new worker", async () => {
  const { engine, workers } = setup();
  const pending = engine.run(request("a"));
  workers[0]!.fire("error", { message: "boom" });
  await assert.rejects(pending, { message: BROWSER_ENGINE_STOPPED });
  assert.equal(workers[0]!.terminated, true);
  const next = engine.run(request("b"));
  assert.equal(workers.length, 2);
  workers[1]!.reply(workers[1]!.posted[0]!.id, answer("ok"));
  assert.equal((await next).message, "ok");
});

test("rejects pending requests when a reply cannot be read", async () => {
  const { engine, workers } = setup();
  const pending = engine.run(request("a"));
  workers[0]!.fire("messageerror", {});
  await assert.rejects(pending, { message: BROWSER_ENGINE_STOPPED });
  void engine.run(request("b"));
  assert.equal(workers.length, 2);
});
