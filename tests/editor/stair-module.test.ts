import assert from "node:assert/strict";
import test from "node:test";
import {
  clampStepCount,
  layoutEqualStair,
  normalizeQuarterTurns,
  normalizedStairEdgeSegments,
  normalizedStairProfile,
  resizeStairWorldBoundary,
  resizeStairBaseWorldBoundary,
  stairEnvelope
} from "../../src/editor/stair-module.ts";

test("lays out equal tread and riser increments in a fixed envelope", () => {
  const state = {
    min: { x: -260, y: -293, z: 0 },
    width: 208,
    runRise: 260,
    stepCount: 5
  };
  const steps = layoutEqualStair(state);

  assert.equal(steps.length, 5);
  assert.ok(steps.every((step) => step.size.y === 52));
  assert.deepEqual(steps.map((step) => step.size.z), [52, 104, 156, 208, 260]);
  assert.deepEqual(stairEnvelope(state).max, { x: -52, y: -33, z: 260 });
});

test("changing the count retains the envelope and recalculates one equal unit", () => {
  const state = {
    min: { x: 0, y: 0, z: 0 },
    width: 200,
    runRise: 240,
    stepCount: 8
  };
  const steps = layoutEqualStair(state);

  assert.equal(steps[0]!.size.y, 30);
  assert.equal(steps[0]!.size.z, 30);
  assert.equal(steps.at(-1)!.size.z, 240);
  assert.deepEqual(stairEnvelope(state).max, { x: 200, y: 240, z: 240 });
});

test("a landing extends only the top step and preserves equal tread and riser units", () => {
  const state = {
    min: { x: 0, y: 0, z: 0 },
    width: 180,
    runRise: 240,
    landingLength: 90,
    stepCount: 3
  };
  const steps = layoutEqualStair(state);

  assert.deepEqual(steps.map((step) => step.size.y), [80, 80, 170]);
  assert.deepEqual(steps.map((step) => step.size.z), [80, 160, 240]);
  assert.deepEqual(steps.map((step) => step.position.y), [40, 120, 245]);
  assert.deepEqual(stairEnvelope(state), {
    min: { x: 0, y: 0, z: 0 },
    max: { x: 180, y: 330, z: 240 }
  });
});

test("step counts remain within the authoring control range", () => {
  assert.equal(clampStepCount(1), 2);
  assert.equal(clampStepCount(6.6), 7);
  assert.equal(clampStepCount(99), 12);
});

test("joined stair profile contains only the exterior stepped boundary", () => {
  assert.deepEqual(normalizedStairProfile(3), [
    { run: 0, rise: 0 },
    { run: 1, rise: 0 },
    { run: 1, rise: 1 },
    { run: 2 / 3, rise: 1 },
    { run: 2 / 3, rise: 2 / 3 },
    { run: 1 / 3, rise: 2 / 3 },
    { run: 1 / 3, rise: 1 / 3 },
    { run: 0, rise: 1 / 3 }
  ]);
});

test("joined stair profile appends a top landing without changing its steps", () => {
  assert.deepEqual(normalizedStairProfile(2, 0.5), [
    { run: 0, rise: 0 },
    { run: 1.5, rise: 0 },
    { run: 1.5, rise: 1 },
    { run: 0.5, rise: 1 },
    { run: 0.5, rise: 0.5 },
    { run: 0, rise: 0.5 }
  ]);
});

test("stair edge segments contain only profile boundaries and width connectors", () => {
  const segments = normalizedStairEdgeSegments(5, 0.25, 0.4);
  const profilePointCount = normalizedStairProfile(5, 0.25, 0.4).length;

  assert.equal(segments.length, profilePointCount * 3);
  assert.ok(segments.every(({ start, end }) =>
    start.x === end.x || (start.y === end.y && start.z === end.z)
  ));
});

test("a stair base raises every tread without changing equal risers or treads", () => {
  const state = {
    min: { x: 0, y: 0, z: 10 },
    width: 180,
    runRise: 240,
    baseHeight: 60,
    stepCount: 3
  };
  const steps = layoutEqualStair(state);

  assert.deepEqual(steps.map((step) => step.size.z), [140, 220, 300]);
  assert.deepEqual(steps.map((step) => step.position.z), [80, 120, 160]);
  assert.equal(stairEnvelope(state).max.z, 310);
  assert.deepEqual(normalizedStairProfile(2, 0, 0.5), [
    { run: 0, rise: 0 },
    { run: 1, rise: 0 },
    { run: 1, rise: 1.5 },
    { run: 0.5, rise: 1.5 },
    { run: 0.5, rise: 1 },
    { run: 0, rise: 1 }
  ]);
});

test("tread and bottom extrusion preserve opposite stair surfaces", () => {
  const stair = {
    min: { x: 0, y: 0, z: 10 },
    width: 120,
    runRise: 200,
    baseHeight: 40,
    stepCount: 4
  };
  const before = stairEnvelope(stair);
  const fromTreads = resizeStairBaseWorldBoundary(stair, 1, 280);
  const fromBottom = resizeStairBaseWorldBoundary(stair, -1, 280);

  assert.equal(stairEnvelope(fromTreads).min.z, before.min.z);
  assert.equal(stairEnvelope(fromTreads).max.z, before.min.z + 280);
  assert.equal(stairEnvelope(fromBottom).max.z, before.max.z);
  assert.equal(stairEnvelope(fromBottom).min.z, before.max.z - 280);
  assert.equal(fromTreads.runRise, stair.runRise);
  assert.equal(fromBottom.runRise, stair.runRise);
});

test("quarter-turn orientations rotate and flip the fixed stair envelope", () => {
  const base = {
    min: { x: 10, y: 20, z: 0 },
    width: 120,
    runRise: 240,
    stepCount: 3
  };
  const ninety = { ...base, orientationQuarterTurns: 1 as const };
  const flipped = { ...base, orientationQuarterTurns: 2 as const };

  assert.deepEqual(stairEnvelope(ninety), {
    min: { x: -50, y: 80, z: 0 },
    max: { x: 190, y: 200, z: 240 }
  });
  assert.deepEqual(layoutEqualStair(ninety).map((step) => step.position), [
    { x: 150, y: 140, z: 40 },
    { x: 70, y: 140, z: 80 },
    { x: -10, y: 140, z: 120 }
  ]);
  assert.deepEqual(layoutEqualStair(flipped).map((step) => step.position.y), [220, 140, 60]);
  assert.equal(normalizeQuarterTurns(-1), 3);
  assert.equal(normalizeQuarterTurns(5), 1);
});

test("180 degree stair resize preserves the opposite world boundary", () => {
  const stair = {
    min: { x: 10, y: 20, z: 0 },
    width: 30,
    runRise: 40,
    landingLength: 10,
    stepCount: 5,
    orientationQuarterTurns: 2 as const
  };
  const resized = resizeStairWorldBoundary(stair, "y", 1, 70);
  const before = stairEnvelope(stair);
  const after = stairEnvelope(resized);
  assert.equal(after.min.y, before.min.y);
  assert.equal(after.max.y, before.min.y + 70);
  assert.equal(resized.landingLength, 30);
});

test("rotated stair width resize does not drift on the other plan axis", () => {
  const stair = {
    min: { x: 10, y: 20, z: 0 },
    width: 120,
    runRise: 240,
    stepCount: 5,
    orientationQuarterTurns: 1 as const
  };
  const before = stairEnvelope(stair);
  const resized = resizeStairWorldBoundary(stair, "y", 1, 180);
  const after = stairEnvelope(resized);

  assert.equal(after.min.y, before.min.y);
  assert.equal(after.max.y, before.min.y + 180);
  assert.equal((after.min.x + after.max.x) / 2, (before.min.x + before.max.x) / 2);
});

test("rotated stair landing resize does not drift on the other plan axis", () => {
  const stair = {
    min: { x: 10, y: 20, z: 0 },
    width: 120,
    runRise: 240,
    landingLength: 40,
    stepCount: 5,
    orientationQuarterTurns: 1 as const
  };
  const before = stairEnvelope(stair);
  const resized = resizeStairWorldBoundary(stair, "x", 1, 340);
  const after = stairEnvelope(resized);

  assert.equal(after.min.x, before.min.x);
  assert.equal(after.max.x, before.min.x + 340);
  assert.equal((after.min.y + after.max.y) / 2, (before.min.y + before.max.y) / 2);
});

test("extending the landing terminal preserves every stair step", () => {
  const stair = {
    min: { x: 10, y: 20, z: 0 },
    width: 120,
    runRise: 240,
    landingLength: 40,
    stepCount: 5,
    orientationQuarterTurns: 3 as const
  };
  const beforeEnvelope = stairEnvelope(stair);
  const beforeSteps = layoutEqualStair(stair).slice(0, -1);
  const resized = resizeStairWorldBoundary(stair, "x", 1, 340);
  const afterEnvelope = stairEnvelope(resized);

  assert.equal(afterEnvelope.min.x, beforeEnvelope.min.x);
  assert.deepEqual(layoutEqualStair(resized).slice(0, -1), beforeSteps);
  assert.equal(resized.runRise, stair.runRise);
  assert.equal(resized.landingLength, 100);
});

test("extending the opposite terminal translates the steps while fixing the landing terminal", () => {
  const stair = {
    min: { x: 10, y: 20, z: 0 },
    width: 120,
    runRise: 240,
    landingLength: 40,
    stepCount: 5,
    orientationQuarterTurns: 3 as const
  };
  const beforeEnvelope = stairEnvelope(stair);
  const beforeSteps = layoutEqualStair(stair).slice(0, -1);
  const resized = resizeStairWorldBoundary(stair, "x", -1, 340);
  const afterEnvelope = stairEnvelope(resized);
  const afterSteps = layoutEqualStair(resized).slice(0, -1);

  assert.equal(afterEnvelope.max.x, beforeEnvelope.max.x);
  assert.ok(afterSteps.every((step, index) =>
    step.position.x === beforeSteps[index]!.position.x - 60
  ));
  assert.equal(resized.runRise, stair.runRise);
  assert.equal(resized.landingLength, 100);
});

test("a top landing follows the staircase through a quarter turn", () => {
  const rotated = {
    min: { x: 10, y: 20, z: 0 },
    width: 120,
    runRise: 240,
    landingLength: 80,
    stepCount: 3,
    orientationQuarterTurns: 1 as const
  };

  assert.deepEqual(stairEnvelope(rotated), {
    min: { x: -90, y: 120, z: 0 },
    max: { x: 230, y: 240, z: 240 }
  });
  assert.deepEqual(layoutEqualStair(rotated).map((step) => ({
    size: step.size,
    position: step.position
  })), [
    { size: { x: 80, y: 120, z: 80 }, position: { x: 190, y: 180, z: 40 } },
    { size: { x: 80, y: 120, z: 160 }, position: { x: 110, y: 180, z: 80 } },
    { size: { x: 160, y: 120, z: 240 }, position: { x: -10, y: 180, z: 120 } }
  ]);
});
