import assert from "node:assert/strict";
import test from "node:test";
import type { KirigamiRequest, SemanticBox, Vector3Tuple } from "../../src/editor/protocol.ts";
import { EngineError, fitRequest, TOLERANCE, type FittedBox } from "../../src/engine/input.ts";
import { MAX_GRID_CELLS, SolidGrid } from "../../src/engine/solid-grid.ts";

const ENGINE: KirigamiRequest["engine"] = {
  axisOrder: "XZ", baseX: 0, baseZ: 0, paperCenterY: 0, inputScale: 1,
  foldAngleDegrees: 90, angularToleranceDegrees: 5, minimumArea: 0
};

function request(parts: { engine?: Partial<KirigamiRequest["engine"]>; solids: SemanticBox[] }): KirigamiRequest {
  return { protocolVersion: "0.1", units: "millimeters", solids: parts.solids, engine: { ...ENGINE, ...parts.engine } };
}

function box(id: string, size: Vector3Tuple, position: Vector3Tuple, zDegrees = 0): SemanticBox {
  return { id, primitive: "box", size, transform: { position, rotationDegrees: [0, 0, zDegrees] } };
}

const fb = (min: Vector3Tuple, max: Vector3Tuple): FittedBox => ({ id: "b", min, max });

test("fitting translates, scales and turns boxes", () => {
  const scene = fitRequest(request({ engine: { baseX: -10, baseZ: 0, paperCenterY: 5, inputScale: 2 },
    solids: [box("a", [4, 2, 1], [-8, 5, 0.5], 90)] }));
  assert.deepEqual(scene.boxes[0], { id: "a", min: [2, -4, 0], max: [6, 4, 2] });
});

test("non-quarter-turn rotation is rejected", () => {
  assert.throws(() => fitRequest(request({ solids: [box("a", [1, 1, 1], [1, 0, 0.5], 45)] })), EngineError);
});

test("a box behind the wall is rejected", () => {
  assert.throws(() => fitRequest(request({ solids: [box("a", [4, 1, 1], [1, 0, 0.5])] })),
    /behind the wall or below the ground/);
});

test("grid lines closer than the tolerance merge", () => {
  const grid = SolidGrid.fromBoxes([fb([0, 0, 0], [10, 10, 10]), fb([0, 10.0000004, 0], [10, 20, 10])], TOLERANCE);
  assert.deepEqual(grid.ys, [0, 10, 20]);
  assert.equal(grid.componentCount(), 1);
});

test("boxes touching only along an edge are separate solids", () => {
  const grid = SolidGrid.fromBoxes([fb([0, 0, 0], [10, 10, 10]), fb([10, 10, 0], [20, 20, 10])], TOLERANCE);
  assert.equal(grid.componentCount(), 2);
  assert.equal(grid.volume(), 2000);
});

test("an unknown axis order, fold angle or position is rejected with a sentence", () => {
  assert.throws(() => fitRequest(request({ engine: { axisOrder: "YX" as "XZ" }, solids: [box("a", [4, 2, 2], [2, 0, 1])] })),
    { message: "The axis order must be XZ or ZX." });
  assert.throws(() => fitRequest(request({ engine: { foldAngleDegrees: Number.NaN }, solids: [box("a", [4, 2, 2], [2, 0, 1])] })),
    { message: "The request is missing a valid fold angle." });
  assert.throws(() => fitRequest(request({ solids: [box("a", [4, 2, 2], [Number.NaN, 0, 1])] })),
    { message: "Module a has an invalid position." });
});

test("a box thinner than the tolerance is rejected instead of vanishing", () => {
  assert.throws(() => fitRequest(request({ solids: [box("thin", [0.0005, 20, 20], [60, 0, 10])] })),
    { message: "Module thin is thinner than the model tolerance." });
});

test("refuses scenes whose grid is too large before building the grid", async () => {
  const { runKirigamiEngine } = await import("../../src/engine/index.ts");
  const solids = Array.from({ length: 200 }, (_, i) => box(`b${i}`, [1, 1, 1], [i * 0.5 + 1, i * 0.45 - 45, i * 0.4 + 1]));
  // Watch allocations rather than the clock, which depends on the machine.
  const Original = globalThis.Uint8Array;
  let largest = 0;
  globalThis.Uint8Array = new Proxy(Original, {
    construct(target, args, newTarget) {
      if (typeof args[0] === "number") largest = Math.max(largest, args[0]);
      return Reflect.construct(target, args, newTarget);
    }
  });
  let result;
  try {
    result = runKirigamiEngine(request({ solids }));
  } finally {
    globalThis.Uint8Array = Original;
  }
  assert.equal(result.ok, false);
  assert.match(result.error ?? "", /^This scene is too complex for the browser engine \([\d,]+ grid cells; the limit is 4,000,000\)\. Remove or merge some modules\.$/);
  assert.ok(largest <= MAX_GRID_CELLS, `built a grid of ${largest.toLocaleString("en-US")} cells`);
});
