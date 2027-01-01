import assert from "node:assert/strict";
import test from "node:test";
import { extendLine, moveLabel } from "../../src/editor/move-axis-cue.ts";

test("the gizmo label names one module as the inspector does and counts several", () => {
  assert.equal(moveLabel(["Box 01"]), "box 1");
  assert.equal(moveLabel(["Box 01", "Stair 02", "Box 03"]), "3 modules");
  assert.equal(moveLabel([]), "");
});

test("the direction line reaches past the module at both ends", () => {
  assert.deepEqual(extendLine({ x: 10, y: 0 }, { x: 20, y: 0 }, 5), [{ x: 5, y: 0 }, { x: 25, y: 0 }]);
});

test("an axis that points straight at the viewer has no direction to extend", () => {
  assert.deepEqual(extendLine({ x: 4, y: 4 }, { x: 4, y: 4 }, 5), [{ x: 4, y: 4 }, { x: 4, y: 4 }]);
});
