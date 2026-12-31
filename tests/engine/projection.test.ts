import assert from "node:assert/strict";
import test from "node:test";
import type { Vector3Tuple } from "../../src/editor/protocol.ts";
import { TOLERANCE, type FittedBox } from "../../src/engine/input.ts";
import { isStableAlong, projectAlong, runProjectionPasses } from "../../src/engine/projection.ts";
import { SolidGrid } from "../../src/engine/solid-grid.ts";

const fb = (min: Vector3Tuple, max: Vector3Tuple): FittedBox => ({ id: "b", min, max });

test("the X pass fills back to the wall and the Z pass down to the ground", () => {
  const floating = SolidGrid.fromBoxes([fb([10, 0, 5], [20, 10, 15])], TOLERANCE);
  assert.equal(projectAlong(floating, "x").volume(), 20 * 10 * 10);
  const result = runProjectionPasses(floating, "XZ");
  assert.equal(result.volume(), 20 * 10 * 15);
  assert.ok(isStableAlong(result, "x") && isStableAlong(result, "z"));
  assert.ok(!isStableAlong(floating, "x"));
});

test("an overhang is filled down to the ground in either order", () => {
  const overhang = SolidGrid.fromBoxes([fb([0, 0, 0], [10, 10, 10]), fb([0, 0, 10], [20, 10, 20])], TOLERANCE);
  assert.equal(runProjectionPasses(overhang, "XZ").volume(), runProjectionPasses(overhang, "ZX").volume());
  assert.equal(runProjectionPasses(overhang, "XZ").volume(), 20 * 10 * 20);
});
