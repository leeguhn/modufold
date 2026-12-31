import assert from "node:assert/strict";
import test from "node:test";

import { chooseResizeAxis, solveBoundaryResize } from "../../src/editor/resize-math.ts";

test("chooses the projected box axis aligned with the pointer drag", () => {
  const axis = chooseResizeAxis(30, 4, [
    { axis: "x", screenX: 1, screenY: 0 },
    { axis: "z", screenX: 0, screenY: -1 }
  ]);
  assert.equal(axis, "x");
});

test("moves one boundary while preserving the opposite boundary", () => {
  assert.deepEqual(solveBoundaryResize(300, 1, 50, 1), {
    dimension: 350,
    clampedBoundaryDelta: 50
  });
  assert.deepEqual(solveBoundaryResize(300, -1, 50, 1), {
    dimension: 250,
    clampedBoundaryDelta: 50
  });
});

test("clamps shrinking before a box crosses through itself", () => {
  assert.deepEqual(solveBoundaryResize(20, 1, -50, 1), {
    dimension: 1,
    clampedBoundaryDelta: -19
  });
});
