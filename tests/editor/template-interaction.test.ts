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
