import assert from "node:assert/strict";
import test from "node:test";
import { nearestAxis } from "../../src/editor/translation-gizmo.ts";

const at = (angle: number) => ({ x: 40 * Math.cos(angle), y: 40 * Math.sin(angle) });

test("a press on an arrow picks that arrow even when two nearly overlap", () => {
  const angles = { x: 0.02, y: -0.24, z: -1.57 };
  assert.equal(nearestAxis(at(0.02), angles), "x");
  assert.equal(nearestAxis(at(-0.24), angles), "y");
  assert.equal(nearestAxis(at(-1.57), angles), "z");
});

test("the nearest arrow is found across the half-turn where angles wrap", () => {
  const angles = { x: 3.1, y: 1.5, z: -1.57 };
  assert.equal(nearestAxis(at(-3.1), angles), "x");
});
