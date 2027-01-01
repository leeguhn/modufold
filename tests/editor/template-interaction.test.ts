import assert from "node:assert/strict";
import test from "node:test";
import {
  decodeTemplateSourceIds,
  templateMeshTrianglePathData
} from "../../src/editor/result-renderer.ts";

test("flattened panel triangles become an SVG hit path", () => {
  const path = templateMeshTrianglePathData({
    id: "panel-1",
    positions: [0, 0, 0, 10, 0, 0, 10, 20, 0, 0, 20, 0],
    indices: [0, 1, 2, 0, 2, 3],
    sourceIds: ["Box 01"]
  });
  assert.equal(path, "M 0 0 L 10 0 L 10 -20 Z M 0 0 L 10 -20 L 0 -20 Z");
});

test("template provenance survives safe SVG attribute encoding", () => {
  const encoded = encodeURIComponent(JSON.stringify(["Box 01", "stair:2:step:4"]));
  assert.deepEqual(decodeTemplateSourceIds(encoded), ["Box 01", "stair:2:step:4"]);
  assert.deepEqual(decodeTemplateSourceIds("%not-json"), []);
  assert.deepEqual(decodeTemplateSourceIds(encodeURIComponent(JSON.stringify(["Box 01", 3]))), []);
});

test("flattened face panels resize along their deployed normal axis", async () => {
  const { templatePanelNormalAxis } = await import("../../src/editor/template-interaction.ts");
  assert.equal(templatePanelNormalAxis("panel_X+_4c27ca448a"), "x");
  assert.equal(templatePanelNormalAxis("panel_Z+_dd3532ee68"), "z");
  assert.equal(templatePanelNormalAxis("panel-1"), null);
  assert.equal(templatePanelNormalAxis("panel_x"), null);
});

test("the sheet shows an opening only where no module in front folds over it", async () => {
  const { templateOpeningIsVisible, templatePointIsCovered } = await import("../../src/editor/template-interaction.ts");
  const frame = { baseX: 0, baseZ: 0, centerY: 0, inputScale: 1 };
  const solid = (id: string, x: number, y0: number, y1: number, z: number) =>
    ({ id, min: { x: 0, y: y0, z: 0 }, max: { x, y: y1, z } });
  const opening = (x: number, y0: number, y1: number, z0: number, z1: number) =>
    ({ min: { x, y: y0, z: z0 }, max: { y: y1, z: z1 } });
  const house = solid("house", 50, 0, 100, 80);
  const door = opening(50, 20, 40, 0, 30);

  assert.equal(templateOpeningIsVisible(door, [house], frame), true);
  assert.equal(templateOpeningIsVisible(door, [house, solid("porch", 70, 10, 60, 40)], frame), false);
  assert.equal(templateOpeningIsVisible(door, [house, solid("step", 70, 10, 60, 10)], frame), true);
  assert.equal(templateOpeningIsVisible(opening(60, 20, 40, 0, 30), [house], frame), false, "on no surface");

  const wallWindow = opening(0, 20, 40, 100, 120);
  assert.equal(templateOpeningIsVisible(wallWindow, [house], frame), true, "above the house, on the wall");
  assert.equal(templateOpeningIsVisible(opening(0, 20, 40, 10, 30), [house], frame), false, "behind the house");

  assert.equal(templatePointIsCovered({ x: 50, y: 30, z: 5 }, [house, solid("step", 70, 10, 60, 10)]), true);
  assert.equal(templatePointIsCovered({ x: 50, y: 30, z: 15 }, [house, solid("step", 70, 10, 60, 10)]), false);
});
