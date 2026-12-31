import assert from "node:assert/strict";
import test from "node:test";
import type { Vector3Tuple } from "../../src/editor/protocol.ts";
import { fitRequest, TOLERANCE, type FittedBox } from "../../src/engine/input.ts";
import { extractPanels, panelPoint, type Panel } from "../../src/engine/panels.ts";
import { runProjectionPasses } from "../../src/engine/projection.ts";
import { SolidGrid } from "../../src/engine/solid-grid.ts";
import { assertPanelsMatch, groupPanelMeshes, loadReference, referenceNames, tolerancesFor, type Bounds } from "./parity-helpers.ts";

const fb = (min: Vector3Tuple, max: Vector3Tuple): FittedBox => ({ id: "b", min, max });

function panelBounds(panel: Panel): Bounds {
  const points = panel.outline.flatMap((polygon) => polygon[0]!).map(([u, v]) => panelPoint(panel, u, v));
  return {
    min: [0, 1, 2].map((axis) => Math.min(...points.map((p) => p[axis]!))) as Vector3Tuple,
    max: [0, 1, 2].map((axis) => Math.max(...points.map((p) => p[axis]!))) as Vector3Tuple
  };
}

test("a single box has one X+ and one Z+ panel", () => {
  const panels = extractPanels(runProjectionPasses(SolidGrid.fromBoxes([fb([0, -30, 0], [40, 30, 30])], TOLERANCE), "XZ"));
  assert.deepEqual(panels.map((p) => [p.axis, p.plane, p.area]), [["X+", 40, 1800], ["Z+", 30, 2400]]);
  assert.match(panels[0]!.id, /^panel_X\+_[0-9a-f]{10}$/);
});

test("coplanar faces of one solid touching only at a corner are separate panels", () => {
  const grid = SolidGrid.fromBoxes([fb([0, 0, 0], [10, 10, 10]), fb([0, 10, 10], [10, 20, 20]), fb([0, 0, 10], [5, 20, 20])], TOLERANCE);
  assert.equal(grid.componentCount(), 1);
  const atTen = extractPanels(grid).filter((p) => p.axis === "X+" && p.plane === 10);
  assert.deepEqual(atTen.map((p) => p.area), [100, 100]);
});

test("panels match Rhino for every reference without openings at 90 degrees", async () => {
  let compared = 0;
  for (const name of await referenceNames()) {
    const { request, response } = await loadReference(name);
    if (!response.ok || (request.cuts ?? []).length > 0 || request.engine.foldAngleDegrees !== 90) continue;
    const scene = fitRequest(request);
    const panels = extractPanels(runProjectionPasses(SolidGrid.fromBoxes(scene.boxes, TOLERANCE), scene.axisOrder));
    const expected = groupPanelMeshes(response.engineResult.posedPanelMeshes);
    const actual = panels.map((p) => ({ id: p.id, axis: p.axis, area: p.area, centroid: p.centroid, bounds: panelBounds(p) }));
    assertPanelsMatch(expected, actual, tolerancesFor(request), { ignoreSourceIds: true, label: name });
    compared += 1;
  }
  assert.ok(compared >= 8, `compared ${compared} scenes`);
});
