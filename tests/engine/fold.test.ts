import assert from "node:assert/strict";
import test from "node:test";
import type { EngineLine, Vector3Tuple } from "../../src/editor/protocol.ts";
import { flattenPanels, posePanels } from "../../src/engine/fold.ts";
import { buildHinges, type HingeResult } from "../../src/engine/hinges.ts";
import { fitRequest, TOLERANCE, type FittedBox } from "../../src/engine/input.ts";
import { identity, transformPoint, type Mat4 } from "../../src/engine/math.ts";
import { extractPanels, panelPoint, type Panel } from "../../src/engine/panels.ts";
import { runProjectionPasses } from "../../src/engine/projection.ts";
import { SolidGrid } from "../../src/engine/solid-grid.ts";
import { assertHingesMatch, assertPanelsMatch, groupPanelMeshes, loadReference, referenceNames, tolerancesFor, type PanelSummary } from "./parity-helpers.ts";

const fb = (min: Vector3Tuple, max: Vector3Tuple): FittedBox => ({ id: "b", min, max });
const round9 = (value: number) => Math.round(value * 1e9) / 1e9 + 0;

function stagesFor(boxes: FittedBox[], order: "XZ" | "ZX" = "XZ") {
  const grid = runProjectionPasses(SolidGrid.fromBoxes(boxes, TOLERANCE), order);
  const panels = extractPanels(grid);
  return { panels, hinges: buildHinges(grid, panels) };
}

function summarize(panel: Panel, transform: Mat4): PanelSummary {
  const points = panel.outline.flatMap((polygon) => polygon[0]!).map(([u, v]) => transformPoint(transform, panelPoint(panel, u, v)));
  return {
    id: panel.id, axis: panel.axis, area: panel.area, centroid: transformPoint(transform, panel.centroid),
    bounds: {
      min: [0, 1, 2].map((axis) => Math.min(...points.map((p) => p[axis]!))) as Vector3Tuple,
      max: [0, 1, 2].map((axis) => Math.max(...points.map((p) => p[axis]!))) as Vector3Tuple
    }
  };
}

function lines(hinges: HingeResult, transforms: Map<string, Mat4>): EngineLine[] {
  return hinges.hinges.map((hinge) => {
    const transform = transforms.get(hinge.nodeA) ?? transforms.get(hinge.nodeB)!;
    return { id: hinge.id, kind: hinge.kind, foldSign: hinge.foldSign, points: [transformPoint(transform, hinge.start), transformPoint(transform, hinge.end)] };
  });
}

test("a single box flattens onto the sheet and closes", () => {
  const { panels, hinges } = stagesFor([fb([0, -30, 0], [40, 30, 30])]);
  const flat = flattenPanels(panels, hinges);
  assert.ok(flat.isFlat && flat.isClosed);
  const xPanel = panels.find((p) => p.axis === "X+")!;
  const corner = transformPoint(flat.transforms.get(xPanel.id)!, [40, -30, 30]);
  assert.deepEqual(corner.map(round9), [10, -30, 0]);
});

test("posing at 90 degrees is the deployed model and angles clamp", () => {
  const { panels, hinges } = stagesFor([fb([0, -30, 0], [40, 30, 30])]);
  const flat = flattenPanels(panels, hinges);
  const pose = posePanels(panels, hinges, flat, 90);
  assert.ok(pose.isClosed);
  assert.ok(pose.transforms.get(panels[0]!.id)!.every((v, i) => Math.abs(v - identity()[i]!) < 1e-12));
  assert.deepEqual(posePanels(panels, hinges, flat, 135).diagnostics, ["Fold angle 135 was clamped to the 0-90 degree range."]);
});

test("flattened and posed panels and hinges match Rhino for references without openings", async () => {
  let compared = 0;
  for (const name of await referenceNames()) {
    const { request, response } = await loadReference(name);
    if (!response.ok || (request.cuts ?? []).length > 0) continue;
    const scene = fitRequest(request);
    const { panels, hinges } = stagesFor(scene.boxes, scene.axisOrder);
    const flat = flattenPanels(panels, hinges);
    const pose = posePanels(panels, hinges, flat, scene.foldAngleDegrees);
    const tol = tolerancesFor(request);
    const e = response.engineResult;
    assert.equal(flat.isFlat, e.flat, `${name} flat`);
    assert.equal(flat.isClosed, e.flatClosed, `${name} flatClosed`);
    assert.equal(pose.isClosed, e.poseClosed, `${name} poseClosed`);
    assertPanelsMatch(groupPanelMeshes(e.template.panelMeshes), panels.map((p) => summarize(p, flat.transforms.get(p.id)!)), tol, { ignoreSourceIds: true, label: `${name} template` });
    assertHingesMatch(e.template.hinges, lines(hinges, flat.transforms), tol, `${name} template`);
    assertPanelsMatch(groupPanelMeshes(e.posedPanelMeshes), panels.map((p) => summarize(p, pose.transforms.get(p.id)!)), tol, { ignoreSourceIds: true, label: `${name} posed` });
    assertHingesMatch(e.posedHinges, lines(hinges, pose.transforms), tol, `${name} posed`);
    compared += 1;
  }
  assert.ok(compared >= 10, `compared ${compared} scenes`);
});
