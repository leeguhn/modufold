import assert from "node:assert/strict";
import test from "node:test";

import {
  A4_SHORT_MM,
  A4_WALL_HEIGHT_MM,
  deriveA4WallGuide
} from "../../src/editor/wall-guide.ts";

test("the modeling wall preserves the folded A4 half-sheet aspect ratio", () => {
  const guide = deriveA4WallGuide({
    min: { x: -475, y: -90, z: 0 },
    max: { x: 445, y: 265, z: 420 }
  });

  assert.equal(guide.baseX, -475);
  assert.ok(
    Math.abs(guide.width / guide.height - A4_SHORT_MM / A4_WALL_HEIGHT_MM) < 1e-12
  );
});

test("the inverse-scaled guide becomes exactly 210 by 148.5 mm", () => {
  const guide = deriveA4WallGuide({
    min: { x: -475, y: -90, z: 0 },
    max: { x: 445, y: 265, z: 420 }
  });

  assert.ok(Math.abs(guide.width * guide.inputScale - A4_SHORT_MM) < 1e-9);
  assert.ok(Math.abs(guide.height * guide.inputScale - A4_WALL_HEIGHT_MM) < 1e-9);
  assert.ok(Math.abs(guide.inputScale - 0.1317931981171384) < 1e-12);
});

test("a captured wall-floor guide remains fixed when modules move", () => {
  const frame = { baseX: -475, baseZ: 0, centerY: 87.5 };
  const lockedGuide = deriveA4WallGuide({
    min: { x: -475, y: -90, z: 0 },
    max: { x: 445, y: 265, z: 420 }
  }, frame);

  assert.equal(lockedGuide.baseX, -475);
  assert.equal(lockedGuide.baseZ, 0);
  assert.equal((lockedGuide.minY + lockedGuide.maxY) / 2, 87.5);
  assert.equal(lockedGuide.inputScale, 0.1317931981171384);
});
