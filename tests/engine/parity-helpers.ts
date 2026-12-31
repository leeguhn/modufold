/** Helpers that compare engine output with recorded Rhino references by position, not by id. */
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { loadReferenceScenes } from "./reference-scenes.ts";
import type { EngineLine, KirigamiRequest } from "../../src/editor/protocol.ts";
import { type PanelSummary, type Tolerances } from "./mesh-summary.ts";

export { groupPanelMeshes, meshArea, meshBounds, meshCentroid, sum, tolerancesFor } from "./mesh-summary.ts";
export type { Bounds, PanelSummary, Tolerances } from "./mesh-summary.ts";

type Vec3 = [number, number, number];
const repoRoot = fileURLToPath(new URL("../..", import.meta.url));


export async function referenceNames(): Promise<string[]> {
  return (await loadReferenceScenes(repoRoot)).map((scene) => scene.name);
}

export async function loadReference(name: string): Promise<{ name: string; request: KirigamiRequest; response: any }> {
  const data = JSON.parse(await readFile(`${repoRoot}tests/fixtures/engine/${name}.json`, "utf8"));
  return { name, request: data.request, response: data.response };
}

const distance = (a: Vec3, b: Vec3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const within = (a: Vec3, b: Vec3, mm: number) => a.every((value, axis) => Math.abs(value - b[axis]!) <= mm);

export function assertClose(actual: number, expected: number, tol: Tolerances, label: string): void {
  assert.ok(Math.abs(actual - expected) <= tol.areaRel * Math.max(Math.abs(expected), 1) + 1e-9,
    `${label}: ${actual} differs from ${expected}`);
}

export function assertPanelsMatch(expected: PanelSummary[], actual: PanelSummary[], tol: Tolerances,
  options: { ignoreSourceIds?: boolean; label?: string } = {}): void {
  const label = options.label ?? "";
  assert.equal(actual.length, expected.length, `${label}: panel count`);
  const used = new Set<number>();
  for (const panel of expected) {
    const candidates = actual
      .map((other, index) => ({ other, index }))
      .filter(({ other, index }) => !used.has(index) && other.axis === panel.axis && within(other.centroid, panel.centroid, tol.mm));
    assert.equal(candidates.length >= 1, true,
      `${label}: no ${panel.axis} panel near centroid ${panel.centroid.map((v) => v.toFixed(4))} (area ${panel.area.toFixed(3)})`);
    const best = candidates.sort((a, b) => distance(a.other.centroid, panel.centroid) - distance(b.other.centroid, panel.centroid))[0]!;
    used.add(best.index);
    assertClose(best.other.area, panel.area, tol, `${label} ${panel.id} area`);
    assert.ok(within(best.other.bounds.min, panel.bounds.min, tol.mm) && within(best.other.bounds.max, panel.bounds.max, tol.mm),
      `${label} ${panel.id} bounds ${JSON.stringify(best.other.bounds)} vs ${JSON.stringify(panel.bounds)}`);
    if (!options.ignoreSourceIds) assert.deepEqual(best.other.sourceIds, panel.sourceIds, `${label} ${panel.id} sourceIds`);
  }
}

export function assertHingesMatch(expected: EngineLine[], actual: EngineLine[], tol: Tolerances, label = ""): void {
  assert.equal(actual.length, expected.length, `${label}: hinge count`);
  const used = new Set<number>();
  for (const hinge of expected) {
    const [a, b] = hinge.points as [Vec3, Vec3];
    const index = actual.findIndex((other, i) => {
      if (used.has(i) || other.kind !== hinge.kind || other.foldSign !== hinge.foldSign) return false;
      const [c, d] = other.points as [Vec3, Vec3];
      return (within(a, c, tol.mm) && within(b, d, tol.mm)) || (within(a, d, tol.mm) && within(b, c, tol.mm));
    });
    assert.ok(index >= 0, `${label}: no ${hinge.kind} ${hinge.foldSign} hinge ${JSON.stringify(hinge.points)}`);
    used.add(index);
  }
}
