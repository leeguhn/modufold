import assert from "node:assert/strict";
import test from "node:test";
import type { EngineLine, Vector3Tuple } from "../../src/editor/protocol.ts";
import { buildHinges, type Hinge } from "../../src/engine/hinges.ts";
import { fitRequest, TOLERANCE, type FittedBox } from "../../src/engine/input.ts";
import { extractPanels } from "../../src/engine/panels.ts";
import { runProjectionPasses } from "../../src/engine/projection.ts";
import { SolidGrid } from "../../src/engine/solid-grid.ts";
import { assertHingesMatch, loadReference, referenceNames, tolerancesFor } from "./parity-helpers.ts";

const fb = (min: Vector3Tuple, max: Vector3Tuple): FittedBox => ({ id: "b", min, max });

function hingesFor(boxes: FittedBox[], order: "XZ" | "ZX" = "XZ") {
  const grid = runProjectionPasses(SolidGrid.fromBoxes(boxes, TOLERANCE), order);
  return buildHinges(grid, extractPanels(grid));
}

const asLine = (hinge: Hinge): EngineLine => ({ id: hinge.id, kind: hinge.kind, foldSign: hinge.foldSign, points: [hinge.start, hinge.end] });

test("a single box has front, internal and back hinges", () => {
  const { hinges, diagnostics } = hingesFor([fb([0, -30, 0], [40, 30, 30])]);
  assert.deepEqual(hinges.map((h) => [h.kind, h.foldSign, h.start, h.end]), [
    ["FRONT_BASE", "INWARD", [40, -30, 0], [40, 30, 0]],
    ["INTERNAL_XZ", "OUTWARD", [40, -30, 30], [40, 30, 30]],
    ["BACK_BASE", "INWARD", [0, -30, 30], [0, 30, 30]]
  ]);
  assert.match(hinges[0]!.id, /^hinge_[0-9a-f]{10}$/);
  assert.deepEqual(diagnostics, []);
});

test("hinges match Rhino for every reference without openings at 90 degrees", async () => {
  let compared = 0;
  for (const name of await referenceNames()) {
    const { request, response } = await loadReference(name);
    if (!response.ok || (request.cuts ?? []).length > 0 || request.engine.foldAngleDegrees !== 90) continue;
    const scene = fitRequest(request);
    const { hinges } = hingesFor(scene.boxes, scene.axisOrder);
    assertHingesMatch(response.engineResult.posedHinges, hinges.map(asLine), tolerancesFor(request), name);
    compared += 1;
  }
  assert.ok(compared >= 8, `compared ${compared} scenes`);
});
