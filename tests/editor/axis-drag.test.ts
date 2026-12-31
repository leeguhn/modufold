import assert from "node:assert/strict";
import test from "node:test";
import { stabilizeProjectedScale } from "../../src/editor/resize-math.ts";

test("preserves normal resize sensitivity for a clearly visible axis", () => {
  assert.equal(stabilizeProjectedScale(2, 2), 2);
});

test("caps resize amplification for a foreshortened axis", () => {
  assert.equal(stabilizeProjectedScale(0.1, 2), 1.2);
});

test("accepts an explicit minimum projection ratio", () => {
  assert.equal(stabilizeProjectedScale(0.1, 2, 0.25), 0.5);
});

test("enforces an absolute interaction floor at distant camera scales", () => {
  assert.equal(stabilizeProjectedScale(0.1, 0.4, 0.6, 0.75), 0.75);
});
