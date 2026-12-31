import assert from "node:assert/strict";
import test from "node:test";
import {
  createParallelModuleLayout,
  derivePaperSnapGrid,
  snapPositionToPaperGrid,
  snapSizeToPaperGrid
} from "../../src/editor/snap-math.ts";

test("derives 2.5 percent movement intervals from the fitted sheet", () => {
  const grid = derivePaperSnapGrid({
    baseX: -475,
    baseZ: 0,
    minY: -700,
    width: 1600,
    height: 1100
  });

  assert.deepEqual(grid.step, { x: 27.5, y: 40, z: 27.5 });
  assert.deepEqual(grid.origin, { x: -475, y: -700, z: 0 });
});

test("snaps a module position to sheet-relative intervals", () => {
  const grid = derivePaperSnapGrid({
    baseX: -475,
    baseZ: 0,
    minY: -700,
    width: 1600,
    height: 1100
  });

  assert.deepEqual(
    snapPositionToPaperGrid({ x: -400, y: -632, z: 61 }, grid),
    { x: -392.5, y: -620, z: 55 }
  );
});

test("snaps only the axis being moved", () => {
  const grid = derivePaperSnapGrid({
    baseX: -475,
    baseZ: 0,
    minY: -700,
    width: 1600,
    height: 1100
  });

  assert.deepEqual(
    snapPositionToPaperGrid({ x: -400, y: -632, z: 61 }, grid, ["x"]),
    { x: -392.5, y: -632, z: 61 }
  );
});

test("snaps dimensions to the same 2.5 percent units", () => {
  const grid = derivePaperSnapGrid({
    baseX: -475,
    baseZ: 0,
    minY: -700,
    width: 1600,
    height: 1100
  });

  assert.deepEqual(
    snapSizeToPaperGrid({ x: 301, y: 181, z: 99 }, grid),
    { x: 302.5, y: 200, z: 110 }
  );
});

test("creates three identical modules evenly spaced along Y on the snap grid", () => {
  const grid = derivePaperSnapGrid({
    baseX: -260,
    baseZ: 0,
    minY: -440,
    width: 980,
    height: 700
  });
  const modules = createParallelModuleLayout(grid);

  assert.equal(modules.length, 3);
  assert.deepEqual(modules[0]!.size, modules[1]!.size);
  assert.deepEqual(modules[1]!.size, modules[2]!.size);
  assert.equal(
    modules[1]!.position.y - modules[0]!.position.y,
    modules[2]!.position.y - modules[1]!.position.y
  );
  assert.equal((modules[0]!.position.x - grid.origin.x) / grid.step.x, 6);
  assert.equal((modules[0]!.position.z - grid.origin.z) / grid.step.z, 6);
});

test("centers a single initial module on the parent sheet", () => {
  const guide = {
    baseX: -260,
    baseZ: 0,
    minY: -440,
    width: 980,
    height: 700
  };
  const grid = derivePaperSnapGrid(guide);
  const [module] = createParallelModuleLayout(grid, 1);

  assert.ok(module);
  assert.equal(module.position.y, guide.minY + guide.width / 2);
});
