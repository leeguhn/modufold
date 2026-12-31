import assert from "node:assert/strict";
import test from "node:test";
import {
  snapBoundSetsToNearbyPlanes,
  snapBoundsToNearbyCenters,
  snapBoundsToNearbyMidpoints,
  snapBoundsToNearbyPlanes,
  snapBoundsToReferenceMidpoints,
  snapMovingBoundaryToNearbyPlane
} from "../../src/editor/module-snap.ts";

test("translation snap aligns module centers exactly", () => {
  const result = snapBoundsToNearbyCenters(
    { min: { x: 0, y: 9.7, z: 0 }, max: { x: 10, y: 19.7, z: 10 } },
    [{ min: { x: -20, y: 0, z: -10 }, max: { x: 30, y: 30, z: 40 } }],
    ["y"],
    { x: 0.5, y: 0.5, z: 0.5 }
  );
  assert.ok(Math.abs(result.delta.y - 0.3) < 1e-9);
  assert.deepEqual(result.snappedAxes, ["y"]);
  assert.equal(result.alignments[0]?.coordinate, 15);
});

test("center snap uses the exact midpoint between target boundaries", () => {
  const result = snapBoundsToNearbyCenters(
    { min: { x: 0, y: 0, z: 14.6 }, max: { x: 10, y: 10, z: 24.6 } },
    [{ min: { x: -20, y: -20, z: 0 }, max: { x: 30, y: 30, z: 40 } }],
    ["z"],
    { x: 0.5, y: 0.5, z: 0.5 }
  );
  assert.ok(Math.abs(result.delta.z - 0.4) < 1e-9);
  assert.equal(result.alignments[0]?.coordinate, 20);
});

test("a module center aligns to the parent sheet center without peer modules", () => {
  const result = snapBoundsToNearbyCenters(
    { min: { x: 10, y: 39.6, z: 20 }, max: { x: 30, y: 59.6, z: 40 } },
    [{ min: { x: 0, y: 0, z: 0 }, max: { x: 100, y: 100, z: 80 } }],
    ["y"],
    { x: 1, y: 1, z: 1 }
  );
  assert.ok(Math.abs(result.delta.y - 0.4) < 1e-9);
  assert.deepEqual(result.snappedAxes, ["y"]);
  assert.equal(result.alignments[0]?.kind, "center");
  assert.equal(result.alignments[0]?.coordinate, 50);
});

test("completed geometry center snap accounts for its fixed sheet anchor", () => {
  const result = snapBoundsToNearbyCenters(
    { min: { x: 0, y: 0, z: 0 }, max: { x: 20, y: 10, z: 79.2 } },
    [{ min: { x: 0, y: 0, z: 0 }, max: { x: 100, y: 100, z: 80 } }],
    ["z"],
    { x: 1, y: 1, z: 1 },
    { min: { x: 0, y: 1, z: 0 }, max: { x: 1, y: 1, z: 1 } }
  );
  assert.ok(Math.abs(result.delta.z - 0.8) < 1e-9);
  assert.equal(result.alignments[0]?.coordinate, 40);
});

test("translation snap makes the nearest pair of module faces exactly coplanar", () => {
  const result = snapBoundsToNearbyPlanes(
    { min: { x: 10.4, y: 0, z: 0 }, max: { x: 20.4, y: 10, z: 10 } },
    [{ min: { x: 20, y: 30, z: 0 }, max: { x: 30, y: 40, z: 10 } }],
    ["x"],
    { x: 0.6, y: 0.6, z: 0.6 }
  );
  assert.ok(Math.abs(result.delta.x + 0.4) < 1e-9);
  assert.deepEqual(result.snappedAxes, ["x"]);
  assert.equal(result.alignments[0]?.kind, "edge");
  assert.equal(result.alignments[0]?.coordinate, 20);
});

test("translation snap centers a module in the gap between two peer edges", () => {
  const result = snapBoundsToNearbyMidpoints(
    { min: { x: 0, y: 0, z: 24.6 }, max: { x: 10, y: 10, z: 34.6 } },
    [
      { min: { x: -20, y: -20, z: 0 }, max: { x: 30, y: 30, z: 20 } },
      { min: { x: -20, y: -20, z: 40 }, max: { x: 30, y: 30, z: 60 } }
    ],
    ["z"],
    { x: 0.5, y: 0.5, z: 0.5 }
  );
  assert.ok(Math.abs(result.delta.z - 0.4) < 1e-9);
  assert.deepEqual(result.snappedAxes, ["z"]);
  assert.equal(result.alignments[0]?.kind, "midpoint");
  assert.equal(result.alignments[0]?.coordinate, 30);
});

test("translation snap centers a module between a paper edge and a peer center", () => {
  const paper = { min: { x: 0, y: 0, z: 0 }, max: { x: 100, y: 100, z: 80 } };
  const peer = { min: { x: 0, y: 45, z: 0 }, max: { x: 20, y: 55, z: 40 } };
  const result = snapBoundsToReferenceMidpoints(
    { min: { x: 0, y: 69.6, z: 0 }, max: { x: 20, y: 79.6, z: 40 } },
    {
      y: [{
        firstCoordinate: 50,
        secondCoordinate: 100,
        firstBounds: peer,
        secondBounds: paper
      }]
    },
    ["y"],
    { x: 0.5, y: 0.5, z: 0.5 }
  );
  assert.ok(Math.abs(result.delta.y - 0.4) < 1e-9);
  assert.deepEqual(result.snappedAxes, ["y"]);
  assert.equal(result.alignments[0]?.coordinate, 75);
});

test("translation snap ignores planes outside the magnetic threshold", () => {
  const result = snapBoundsToNearbyPlanes(
    { min: { x: 0, y: 0, z: 0 }, max: { x: 10, y: 10, z: 10 } },
    [{ min: { x: 12, y: 0, z: 0 }, max: { x: 22, y: 10, z: 10 } }],
    ["x"],
    { x: 1, y: 1, z: 1 }
  );
  assert.deepEqual(result.snappedAxes, []);
  assert.equal(result.delta.x, 0);
});

test("compound stair snapping aligns repeated internal planes while envelopes overlap", () => {
  const result = snapBoundSetsToNearbyPlanes(
    [
      { min: { x: 0, y: 0, z: 0 }, max: { x: 10, y: 10, z: 10 } },
      { min: { x: 0, y: 10, z: 0 }, max: { x: 10, y: 20, z: 20 } },
      { min: { x: 0, y: 20, z: 0 }, max: { x: 10, y: 30, z: 30 } }
    ],
    [
      { min: { x: 0, y: 10.3, z: 0 }, max: { x: 10, y: 20.3, z: 10 } },
      { min: { x: 0, y: 20.3, z: 0 }, max: { x: 10, y: 30.3, z: 20 } }
    ],
    ["y"],
    { x: 0.5, y: 0.5, z: 0.5 }
  );
  assert.ok(Math.abs(result.delta.y - 0.3) < 1e-9);
  assert.deepEqual(result.snappedAxes, ["y"]);
});

test("resize snap preserves the opposite face and lands exactly on a nearby plane", () => {
  const result = snapMovingBoundaryToNearbyPlane(
    0,
    19.7,
    1,
    [{ min: { x: 20, y: 0, z: 0 }, max: { x: 30, y: 10, z: 10 } }],
    "x",
    0.5,
    1
  );
  assert.deepEqual(result, { boundary: 20, dimension: 20, snapped: true });
});
