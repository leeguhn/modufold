import assert from "node:assert/strict";
import test from "node:test";

import {
  layoutArchCurve,
  layoutArchOutline,
  standardArchRise
} from "../../src/editor/arch-module.ts";

test("a proportioned standard arch uses a semicircular rise", () => {
  assert.equal(standardArchRise(80, 120), 40);
  const curve = layoutArchCurve(80, 120, 24);
  assert.ok(Math.abs(curve[0]!.y + 40) < 1e-9);
  assert.ok(Math.abs(curve[0]!.z - 20) < 1e-9);
  assert.ok(Math.abs(curve[12]!.y) < 1e-9);
  assert.ok(Math.abs(curve[12]!.z - 60) < 1e-9);
  assert.ok(Math.abs(curve.at(-1)!.y - 40) < 1e-9);
  assert.ok(Math.abs(curve.at(-1)!.z - 20) < 1e-9);
});

test("a squat arch remains inside its authored height", () => {
  const outline = layoutArchOutline(120, 60, 24);
  assert.equal(standardArchRise(120, 60), 30);
  assert.ok(outline.every((point) => point.z >= -30 - 1e-9 && point.z <= 30 + 1e-9));
});

test("the generated arch curve is symmetric", () => {
  const curve = layoutArchCurve(90, 140, 20);
  curve.forEach((point, index) => {
    const opposite = curve[curve.length - index - 1]!;
    assert.ok(Math.abs(point.y + opposite.y) < 1e-9);
    assert.ok(Math.abs(point.z - opposite.z) < 1e-9);
  });
});
