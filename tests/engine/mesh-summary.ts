/** Summaries of engine meshes, used to compare output with the recorded references. */
import type { EngineMesh, KirigamiRequest } from "../../src/editor/protocol.ts";

type Vec3 = [number, number, number];

export interface Bounds { min: Vec3; max: Vec3 }
export interface PanelSummary {
  id: string;
  axis: "X+" | "Z+";
  area: number;
  centroid: Vec3;
  bounds: Bounds;
  sourceIds?: string[];
}
export interface Tolerances { mm: number; areaRel: number }

function triangles(mesh: EngineMesh): Array<[Vec3, Vec3, Vec3]> {
  const point = (index: number): Vec3 => [mesh.positions[index * 3]!, mesh.positions[index * 3 + 1]!, mesh.positions[index * 3 + 2]!];
  const output: Array<[Vec3, Vec3, Vec3]> = [];
  for (let t = 0; t < mesh.indices.length; t += 3) output.push([point(mesh.indices[t]!), point(mesh.indices[t + 1]!), point(mesh.indices[t + 2]!)]);
  return output;
}

function triangleArea([a, b, c]: [Vec3, Vec3, Vec3]): number {
  const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
  return Math.hypot(u[1]! * v[2]! - u[2]! * v[1]!, u[2]! * v[0]! - u[0]! * v[2]!, u[0]! * v[1]! - u[1]! * v[0]!) / 2;
}

export function meshArea(mesh: EngineMesh): number {
  return sum(triangles(mesh).map(triangleArea));
}

function weightedCentroid(meshes: EngineMesh[]): { area: number; centroid: Vec3 } {
  let area = 0;
  const total: Vec3 = [0, 0, 0];
  for (const mesh of meshes) for (const tri of triangles(mesh)) {
    const a = triangleArea(tri);
    area += a;
    for (let axis = 0; axis < 3; axis += 1) total[axis]! += a * (tri[0][axis]! + tri[1][axis]! + tri[2][axis]!) / 3;
  }
  return { area, centroid: total.map((value) => (area > 0 ? value / area : 0)) as Vec3 };
}

export function meshCentroid(mesh: EngineMesh): Vec3 {
  return weightedCentroid([mesh]).centroid;
}

export function meshBounds(meshes: EngineMesh | EngineMesh[]): Bounds {
  const min: Vec3 = [Infinity, Infinity, Infinity];
  const max: Vec3 = [-Infinity, -Infinity, -Infinity];
  for (const mesh of Array.isArray(meshes) ? meshes : [meshes]) {
    for (let index = 0; index < mesh.positions.length; index += 1) {
      const axis = index % 3;
      min[axis] = Math.min(min[axis]!, mesh.positions[index]!);
      max[axis] = Math.max(max[axis]!, mesh.positions[index]!);
    }
  }
  return { min, max };
}

/** One summary per panel; `-fragment-N` meshes of one panel are combined. */
export function groupPanelMeshes(meshes: EngineMesh[]): PanelSummary[] {
  const groups = new Map<string, EngineMesh[]>();
  for (const mesh of meshes) {
    const id = mesh.id.replace(/-fragment-\d+$/, "");
    groups.set(id, [...(groups.get(id) ?? []), mesh]);
  }
  return [...groups].map(([id, group]) => {
    const { area, centroid } = weightedCentroid(group);
    return {
      id,
      axis: id.startsWith("panel_X+") ? "X+" : "Z+",
      area,
      centroid,
      bounds: meshBounds(group),
      sourceIds: [...new Set(group.flatMap((mesh) => mesh.sourceIds ?? []))].sort()
    };
  });
}

export function tolerancesFor(request: KirigamiRequest): Tolerances {
  return (request.cuts ?? []).some((cut) => cut.primitive === "arch-cut") ? { mm: 0.1, areaRel: 5e-3 } : { mm: 1e-3, areaRel: 1e-4 };
}

export function sum(values: number[]): number {
  return values.reduce((total, value) => total + value, 0);
}
