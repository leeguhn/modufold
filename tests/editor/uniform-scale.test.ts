import assert from "node:assert/strict";
import test from "node:test";
import { maximumNonCoveringCutScale, maximumScaleFactor, scalePivot, scalePoint, verticalScaleValue } from "../../src/editor/uniform-scale.ts";

test("a centered group scales member positions about its shared center", () => {
  const bounds = { min: { x: 0, y: 0, z: 0 }, max: { x: 20, y: 10, z: 10 } };
  const pivot = scalePivot(bounds, { x: 0, y: 0, z: 0 });
  assert.deepEqual(pivot, { x: 10, y: 5, z: 5 });
  assert.deepEqual(scalePoint({ x: 5, y: 5, z: 5 }, pivot, 2), { x: 0, y: 5, z: 5 });
});

test("maximum factor respects the nearest paper boundary", () => {
  const bounds = { min: { x: 0, y: 0, z: 0 }, max: { x: 20, y: 10, z: 10 } };
  const limits = { min: { x: -10, y: -10, z: -10 }, max: { x: 30, y: 20, z: 20 } };
  assert.equal(maximumScaleFactor(bounds, { x: 10, y: 5, z: 5 }, limits), 2);
});

test("vertical pointer movement maps upward to a larger scale value", () => {
  assert.equal(verticalScaleValue(100, 100, 100, 25, 200, 2.5), 200);
  assert.equal(verticalScaleValue(200, 100, 100, 25, 200, 2.5), 25);
  assert.equal(verticalScaleValue(150, 100, 100, 25, 200, 2.5), 112.5);
});

test("an arch scale stops before it completely consumes its target face", () => {
  const maximum = maximumNonCoveringCutScale({
    center: { x: 0, y: 0, z: 50 },
    pivot: { x: 0, y: 0, z: 0 },
    width: 120,
    height: 100,
    pattern: "arch",
    container: { min: { x: 0, y: -50, z: 0 }, max: { x: 0, y: 50, z: 100 } },
    maximum: 2
  });
  assert.ok(maximum > 1 && maximum < 2);
});

test("a rectangular opening also stops before erasing its target face", () => {
  const maximum = maximumNonCoveringCutScale({
    center: { x: 0, y: 0, z: 25 },
    pivot: { x: 0, y: 0, z: 0 },
    width: 50,
    height: 50,
    pattern: "door",
    container: { min: { x: 0, y: -50, z: 0 }, max: { x: 0, y: 50, z: 100 } },
    maximum: 2
  });
  assert.ok(maximum > 1 && maximum < 2);
});
