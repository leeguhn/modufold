import assert from "node:assert/strict";
import test from "node:test";
import type { KirigamiResponse } from "../../src/editor/protocol.ts";
import { runKirigamiEngine, type EngineFailure } from "../../src/engine/index.ts";
import { assertClose, assertHingesMatch, assertPanelsMatch, groupPanelMeshes, loadReference, meshArea, meshBounds, referenceNames, sum, tolerancesFor } from "./parity-helpers.ts";

test("the engine reproduces every Rhino reference", async () => {
  const names = await referenceNames();
  assert.ok(names.length >= 23);
  for (const name of names) {
    const { request, response: expected } = await loadReference(name);
    const actual = runKirigamiEngine(request);
    if (!expected.ok) {
      assert.equal(actual.ok, false, name);
      assert.equal((actual as EngineFailure).failureKind, "engine", name);
      assert.ok(expected.error.endsWith((actual as EngineFailure).error), `${name}: ${(actual as EngineFailure).error}`);
      continue;
    }
    assert.equal(actual.ok, true, `${name}: ${(actual as EngineFailure).error ?? ""}`);
    const e = expected.engineResult;
    const a = (actual as KirigamiResponse).engineResult!;
    for (const key of ["sourceBreps", "finalBreps", "panels", "xPanels", "zPanels", "hinges",
      "flattenedPanels", "posedPanels", "flat", "flatClosed", "poseClosed"] as const) {
      assert.equal(a[key], e[key], `${name} ${key}`);
    }
    const tol = tolerancesFor(request);
    assertPanelsMatch(groupPanelMeshes(e.posedPanelMeshes), groupPanelMeshes(a.posedPanelMeshes), tol, { label: `${name} posed` });
    assertPanelsMatch(groupPanelMeshes(e.template.panelMeshes), groupPanelMeshes(a.template.panelMeshes), tol, { label: `${name} template` });
    assertHingesMatch(e.posedHinges, a.posedHinges, tol, `${name} posed`);
    assertHingesMatch(e.template.hinges, a.template.hinges, tol, `${name} template`);
    assert.deepEqual(a.template.paperBounds, e.template.paperBounds, `${name} paperBounds`);
    assert.deepEqual(a.template.spine.points, e.template.spine.points, `${name} spine`);
    assertClose(sum(a.template.paperMeshes.map(meshArea)), sum(e.template.paperMeshes.map(meshArea)), tol, `${name} flat paper area`);
    assertClose(sum(a.posedPaperMeshes.map(meshArea)), sum(e.posedPaperMeshes.map(meshArea)), tol, `${name} posed paper area`);
    const [eb, ab] = [meshBounds(e.posedPaperMeshes), meshBounds(a.posedPaperMeshes)];
    for (const axis of [0, 1, 2]) {
      assert.ok(Math.abs(eb.min[axis]! - ab.min[axis]!) <= tol.mm && Math.abs(eb.max[axis]! - ab.max[axis]!) <= tol.mm,
        `${name} posed paper bounds ${JSON.stringify(ab)} vs ${JSON.stringify(eb)}`);
    }
  }
});

test("a failure is a sentence, not a thrown error", () => {
  const result = runKirigamiEngine({
    protocolVersion: "0.1", units: "millimeters",
    solids: [{ id: "a", primitive: "box", size: [10, 10, 10], transform: { position: [0, 0, 5], rotationDegrees: [0, 0, 30] } }],
    engine: { axisOrder: "XZ", baseX: 0, baseZ: 0, paperCenterY: 0, inputScale: 1, foldAngleDegrees: 90, angularToleranceDegrees: 5, minimumArea: 0 }
  });
  assert.deepEqual(result, { ok: false, error: "Modules may only turn about the vertical axis in quarter turns.", failureKind: "engine" });
});

test("an opening that removes a whole panel drops its hinges and says so", () => {
  const result = runKirigamiEngine({
    protocolVersion: "0.1", units: "millimeters",
    solids: [{ id: "a", primitive: "box", size: [40, 60, 30], transform: { position: [20, 0, 15], rotationDegrees: [0, 0, 0] } }],
    cuts: [{ id: "c", primitive: "rectangle-cut", plane: "YZ", size: [60, 30], transform: { position: [40, 0, 15] } }],
    engine: { axisOrder: "XZ", baseX: 0, baseZ: 0, paperCenterY: 0, inputScale: 1, foldAngleDegrees: 90, angularToleranceDegrees: 5, minimumArea: 0 }
  }) as KirigamiResponse;
  assert.equal(result.ok, true);
  const e = result.engineResult!;
  assert.equal(e.posedPanelMeshes.length, 1);
  assert.deepEqual(e.template.hinges.map((h) => h.kind), ["BACK_BASE"]);
  assert.deepEqual(e.posedHinges.map((h) => h.kind), ["BACK_BASE"]);
  assert.ok(e.diagnostics.some((line) => /^Opening c removes panel panel_X\+_[0-9a-f]{10}\.$/.test(line)), e.diagnostics.join("; "));
});
