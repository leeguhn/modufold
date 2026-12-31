import assert from "node:assert/strict";
import test from "node:test";
import { area, difference, rectangle, union } from "../../src/engine/polygon.ts";

test("a slit narrower than the tolerance between panels leaves no island of paper", () => {
  const panels = union([rectangle(-10, -5, 0, 5)], [rectangle(1e-7, -5, 10, 5)], [rectangle(-10, 5, 10, 8)], [rectangle(-10, -8, 10, -5)]);
  const paper = difference([rectangle(-20, -20, 20, 20)], panels);
  assert.equal(paper.length, 1);
  assert.equal(paper[0]!.length, 2);
  assert.ok(Math.abs(area(paper) - (1600 - 320)) < 1e-5);
});

test("a narrow but real gap is kept", () => {
  const panels = union([rectangle(-10, -5, 0, 5)], [rectangle(0.01, -5, 10, 5)], [rectangle(-10, 5, 10, 8)], [rectangle(-10, -8, 10, -5)]);
  assert.equal(difference([rectangle(-20, -20, 20, 20)], panels).length, 2);
});
