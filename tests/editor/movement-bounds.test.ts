import assert from "node:assert/strict";
import test from "node:test";
import {
  constrainPositionToBounds,
  constrainResizeToBounds,
  orientedBoxBounds
} from "../../src/editor/movement-bounds.ts";

const paper = {
  min: { x: -475, y: -700, z: 0 },
  max: { x: 650, y: 900, z: 1125 }
};

test("keeps an object position unchanged while its full bounds remain inside the sheet", () => {
  const result = constrainPositionToBounds(
    { x: 0, y: 0, z: 100 },
    { min: { x: -50, y: -40, z: 20 }, max: { x: 50, y: 40, z: 180 } },
    paper
  );

  assert.deepEqual(result.position, { x: 0, y: 0, z: 100 });
  assert.deepEqual(result.constrainedAxes, []);
});

test("stops movement at the wall, ground, and outer sheet edges", () => {
  const result = constrainPositionToBounds(
    { x: -500, y: 950, z: -25 },
    { min: { x: -650, y: 850, z: -100 }, max: { x: -350, y: 1050, z: 50 } },
    paper
  );

  assert.deepEqual(result.position, { x: -325, y: 800, z: 75 });
  assert.deepEqual(result.constrainedAxes, ["x", "y", "z"]);
});

test("stops movement at the positive X and Z limits", () => {
  const result = constrainPositionToBounds(
    { x: 625, y: 0, z: 1100 },
    { min: { x: 525, y: -50, z: 1000 }, max: { x: 725, y: 50, z: 1200 } },
    paper
  );

  assert.deepEqual(result.position, { x: 550, y: 0, z: 1025 });
  assert.deepEqual(result.constrainedAxes, ["x", "z"]);
});

test("stops an edge resize at the paper boundary while preserving the opposite face", () => {
  const result = constrainResizeToBounds(
    { position: { x: 0, y: 0, z: 0 }, size: { x: 2, y: 2, z: 2 } },
    { position: { x: 5, y: 0, z: 0 }, size: { x: 12, y: 2, z: 2 } },
    { x: 0, y: 0, z: 0, w: 1 },
    { min: { x: -5, y: -5, z: -5 }, max: { x: 5, y: 5, z: 5 } }
  );

  assert.equal(result.constrained, true);
  assert.ok(Math.abs(result.state.size.x - 6) < 1e-9);
  assert.ok(Math.abs(result.state.position.x - 2) < 1e-9);
  assert.ok(Math.abs(orientedBoxBounds(result.state, { x: 0, y: 0, z: 0, w: 1 }).max.x - 5) < 1e-9);
});

test("constrains a rotated edge resize against its resulting world-space boundary", () => {
  const halfSqrt = Math.SQRT1_2;
  const quaternion = { x: 0, y: 0, z: halfSqrt, w: halfSqrt };
  const result = constrainResizeToBounds(
    { position: { x: 0, y: 0, z: 0 }, size: { x: 2, y: 2, z: 2 } },
    { position: { x: 0, y: 9, z: 0 }, size: { x: 20, y: 2, z: 2 } },
    quaternion,
    { min: { x: -20, y: -5, z: -5 }, max: { x: 20, y: 5, z: 5 } }
  );

  const bounds = orientedBoxBounds(result.state, quaternion);
  assert.equal(result.constrained, true);
  assert.ok(Math.abs(bounds.max.y - 5) < 1e-9);
  assert.ok(Math.abs(bounds.min.y + 1) < 1e-9);
});

test("stops centered inspector scaling at both paper edges", () => {
  const result = constrainResizeToBounds(
    { position: { x: 0, y: 0, z: 0 }, size: { x: 2, y: 2, z: 2 } },
    { position: { x: 0, y: 0, z: 0 }, size: { x: 20, y: 2, z: 2 } },
    { x: 0, y: 0, z: 0, w: 1 },
    { min: { x: -5, y: -5, z: -5 }, max: { x: 5, y: 5, z: 5 } }
  );

  assert.ok(Math.abs(result.state.size.x - 10) < 1e-8);
  assert.equal(result.state.position.x, 0);
});
