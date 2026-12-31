import assert from "node:assert/strict";
import test from "node:test";
import type { Vector3Tuple } from "../../src/editor/protocol.ts";
import { fitRequest, TOLERANCE, type FittedBox, type FittedCut } from "../../src/engine/input.ts";
import { ArchOpening, cutPanels } from "../../src/engine/openings.ts";
import { extractPanels, panelPoint } from "../../src/engine/panels.ts";
import { area, bounds, centroid } from "../../src/engine/polygon.ts";
import { runProjectionPasses } from "../../src/engine/projection.ts";
import { SolidGrid } from "../../src/engine/solid-grid.ts";
import { assertPanelsMatch, groupPanelMeshes, loadReference, referenceNames, tolerancesFor } from "./parity-helpers.ts";

const fb = (min: Vector3Tuple, max: Vector3Tuple): FittedBox => ({ id: "b", min, max });
const cut = (partial: Partial<FittedCut>): FittedCut => ({
  id: "c", primitive: "rectangle-cut", target: "auto", x: 40, y: 0, z: 0, width: 10, height: 10, rise: 0, ...partial
});
const panelsFor = (boxes: FittedBox[], order: "XZ" | "ZX" = "XZ") =>
  extractPanels(runProjectionPasses(SolidGrid.fromBoxes(boxes, TOLERANCE), order));

test("an arch outline reaches its apex and springs", () => {
  const ring = new ArchOpening(cut({ primitive: "arch-cut", width: 20, height: 40, rise: 10 })).outline();
  assert.ok(ring.some(([u, v]) => Math.abs(u) < 1e-9 && Math.abs(v - 20) < 1e-9));
  assert.ok(ring.some(([u, v]) => Math.abs(u + 10) < 1e-9 && Math.abs(v - 10) < 1e-9));
  const opening = new ArchOpening(cut({ primitive: "arch-cut", width: 20, height: 40, rise: 10 }));
  assert.ok(Math.abs(opening.arc.radius - 10) < 1e-12);
});

test("a tall arch with a rise beyond half its width stays one closed outline", () => {
  const ring = new ArchOpening(cut({ primitive: "arch-cut", width: 20, height: 40, rise: 18 })).outline();
  assert.ok(area([[ring]]) > 20 * 22);
  assert.ok(Math.max(...ring.map(([u]) => Math.abs(u))) > 10.5);
  assert.ok(Math.abs(Math.max(...ring.map(([, v]) => v)) - 20) < 1e-9);
});

test("a rectangle cut removes its area from the front panel only", () => {
  const panels = panelsFor([fb([0, -40, 0], [40, 40, 60])]);
  const result = cutPanels(panels, [cut({ x: 40, y: 0, z: 15, width: 20, height: 30 })]);
  assert.equal(area(result.get(panels[0]!.id)!), 80 * 60 - 600);
  assert.equal(area(result.get(panels[1]!.id)!), 80 * 40);
});

test("an opening that misses every panel changes nothing; one that covers a panel removes it", () => {
  const panels = panelsFor([fb([0, -40, 0], [40, 40, 60])]);
  assert.equal(area(cutPanels(panels, [cut({ x: 40, y: 500, z: 15, width: 20, height: 30 })]).get(panels[0]!.id)!), 4800);
  assert.deepEqual(cutPanels(panels, [cut({ x: 40, y: 0, z: 30, width: 200, height: 200 })]).get(panels[0]!.id), []);
});

test("host-wall cuts leave panels alone", () => {
  const panels = panelsFor([fb([0, -40, 0], [40, 40, 60])]);
  assert.equal(area(cutPanels(panels, [cut({ target: "host-wall", x: 40, y: 0, z: 15, width: 20, height: 30 })]).get(panels[0]!.id)!), 4800);
});

test("cut panels match Rhino's posed meshes for references with panel openings at 90 degrees", async () => {
  let compared = 0;
  for (const name of await referenceNames()) {
    const { request, response } = await loadReference(name);
    if (!response.ok || (request.cuts ?? []).length === 0 || request.engine.foldAngleDegrees !== 90) continue;
    const scene = fitRequest(request);
    const panels = panelsFor(scene.boxes, scene.axisOrder);
    const fragments = cutPanels(panels, scene.cuts);
    const actual = panels.flatMap((panel) => {
      const outline = fragments.get(panel.id)!;
      if (outline.length === 0) return [];
      const [u0, v0, u1, v1] = bounds(outline);
      const [cu, cv] = centroid(outline);
      const corners = [panelPoint(panel, u0, v0), panelPoint(panel, u1, v1)];
      return [{
        id: panel.id, axis: panel.axis, area: area(outline), centroid: panelPoint(panel, cu, cv),
        bounds: {
          min: [0, 1, 2].map((axis) => Math.min(corners[0]![axis]!, corners[1]![axis]!)) as Vector3Tuple,
          max: [0, 1, 2].map((axis) => Math.max(corners[0]![axis]!, corners[1]![axis]!)) as Vector3Tuple
        }
      }];
    });
    assertPanelsMatch(groupPanelMeshes(response.engineResult.posedPanelMeshes), actual, tolerancesFor(request), { ignoreSourceIds: true, label: name });
    compared += 1;
  }
  assert.ok(compared >= 6, `compared ${compared} scenes`);
});
