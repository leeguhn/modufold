import assert from "node:assert/strict";
import test from "node:test";
import { sha1Hex } from "../../src/engine/hash.ts";
import { multiply, rotationAboutLine, transformPoint } from "../../src/engine/math.ts";

const round9 = (value: number) => Math.round(value * 1e9) / 1e9 + 0;

test("sha1 matches the standard test vector", () => {
  assert.equal(sha1Hex("abc"), "a9993e364706816aba3e25717850c26c9cd0d89d");
  assert.equal(sha1Hex(""), "da39a3ee5e6b4b0d3255bfef95601890afd80709");
  assert.equal(sha1Hex("a".repeat(1000)), "291e9a6c66994949b57ba5e650361e98fc36b1ba");
});

test("a quarter turn about +Y through a point moves +X onto -Z", () => {
  const m = rotationAboutLine(Math.PI / 2, [0, 1, 0], [10, 0, 0]);
  assert.deepEqual(transformPoint(m, [11, 5, 0]).map(round9), [10, 5, -1]);
});

test("multiply applies the right-hand matrix first", () => {
  const a = rotationAboutLine(Math.PI / 2, [0, 0, 1], [0, 0, 0]);
  const b = rotationAboutLine(Math.PI / 2, [1, 0, 0], [0, 0, 0]);
  assert.deepEqual(transformPoint(multiply(a, b), [0, 1, 0]).map(round9), [0, 0, 1]);
});
