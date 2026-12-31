/** Connected +X / +Z faces of the final solid (`panelization.build_panels`). */
import { sha1Hex } from "./hash.ts";
import { TOLERANCE } from "./input.ts";
import type { Vec3 } from "./math.ts";
import { unionRectangles, type MultiPolygon } from "./polygon.ts";
import type { SolidGrid } from "./solid-grid.ts";

export interface Panel {
  id: string;
  axis: "X+" | "Z+";
  plane: number;
  component: number;
  /** Panel coordinates: (y, z) for X+, (x, y) for Z+. */
  outline: MultiPolygon;
  area: number;
  centroid: Vec3;
  /** Keys "i,j,k" of the solid cells whose +axis face belongs to the panel. */
  cells: Set<string>;
}

export const cellKey = (i: number, j: number, k: number) => `${i},${j},${k}`;

export function panelPoint(panel: Panel, u: number, v: number): Vec3 {
  return panel.axis === "X+" ? [panel.plane, u, v] : [u, v, panel.plane];
}

export function quantize(value: number, tolerance: number): number {
  return Math.round(value / Math.max(Math.abs(tolerance), 1e-7)) + 0;
}

function panelId(axis: "X+" | "Z+", plane: number, centroid: Vec3, area: number): string {
  const signature = [
    axis,
    quantize(plane, TOLERANCE),
    quantize(centroid[0], TOLERANCE),
    quantize(centroid[1], TOLERANCE),
    quantize(centroid[2], TOLERANCE),
    quantize(area, TOLERANCE * TOLERANCE)
  ].join("|");
  return `panel_${axis}_${sha1Hex(signature).slice(0, 10)}`;
}

interface Face { i: number; j: number; k: number; a: number; b: number }

export function extractPanels(grid: SolidGrid): Panel[] {
  const labels = grid.components();
  const groups = new Map<string, { axis: "X+" | "Z+"; planeIndex: number; component: number; faces: Face[] }>();
  for (let i = 0; i < grid.nx; i += 1) for (let j = 0; j < grid.ny; j += 1) for (let k = 0; k < grid.nz; k += 1) {
    if (!grid.occupied(i, j, k)) continue;
    const component = labels[grid.index(i, j, k)]!;
    // a/b are the in-plane grid indices: (j, k) for X+, (i, j) for Z+.
    if (!grid.occupied(i + 1, j, k)) {
      const key = `X+|${component}|${i + 1}`;
      if (!groups.has(key)) groups.set(key, { axis: "X+", planeIndex: i + 1, component, faces: [] });
      groups.get(key)!.faces.push({ i, j, k, a: j, b: k });
    }
    if (!grid.occupied(i, j, k + 1)) {
      const key = `Z+|${component}|${k + 1}`;
      if (!groups.has(key)) groups.set(key, { axis: "Z+", planeIndex: k + 1, component, faces: [] });
      groups.get(key)!.faces.push({ i, j, k, a: i, b: j });
    }
  }

  const panels: Panel[] = [];
  for (const group of groups.values()) {
    const [uLines, vLines] = group.axis === "X+" ? [grid.ys, grid.zs] : [grid.xs, grid.ys];
    const plane = group.axis === "X+" ? grid.xs[group.planeIndex]! : grid.zs[group.planeIndex]!;
    const byCell = new Map(group.faces.map((face) => [`${face.a},${face.b}`, face]));
    const seen = new Set<string>();
    for (const seed of group.faces) {
      const seedKey = `${seed.a},${seed.b}`;
      if (seen.has(seedKey)) continue;
      seen.add(seedKey);
      const members: Face[] = [];
      const stack = [seed];
      while (stack.length > 0) {
        const face = stack.pop()!;
        members.push(face);
        for (const [da, db] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
          const key = `${face.a + da},${face.b + db}`;
          const neighbor = byCell.get(key);
          if (neighbor && !seen.has(key)) { seen.add(key); stack.push(neighbor); }
        }
      }
      panels.push(buildPanel(group.axis, plane, group.component, members, uLines, vLines));
    }
  }
  const order = (panel: Panel) => (panel.axis === "X+" ? [0, panel.plane, panel.centroid[1], panel.centroid[2]] : [1, panel.plane, panel.centroid[1], panel.centroid[0]]);
  return panels.sort((p, q) => {
    const [a, b] = [order(p), order(q)];
    for (let index = 0; index < a.length; index += 1) if (a[index] !== b[index]) return a[index]! - b[index]!;
    return 0;
  });
}

function buildPanel(axis: "X+" | "Z+", plane: number, component: number, faces: Face[], uLines: number[], vLines: number[]): Panel {
  // Merge each row of faces (constant b) into runs along a before the polygon union.
  const rows = new Map<number, number[]>();
  for (const face of faces) rows.set(face.b, [...(rows.get(face.b) ?? []), face.a]);
  const rects: [number, number, number, number][] = [];
  let area = 0;
  let su = 0;
  let sv = 0;
  for (const [b, as] of rows) {
    as.sort((x, y) => x - y);
    let start = as[0]!;
    for (let index = 1; index <= as.length; index += 1) {
      if (index < as.length && as[index] === as[index - 1]! + 1) continue;
      const end = as[index - 1]! + 1;
      const rect: [number, number, number, number] = [uLines[start]!, vLines[b]!, uLines[end]!, vLines[b + 1]!];
      rects.push(rect);
      const rectArea = (rect[2] - rect[0]) * (rect[3] - rect[1]);
      area += rectArea;
      su += rectArea * (rect[0] + rect[2]) / 2;
      sv += rectArea * (rect[1] + rect[3]) / 2;
      if (index < as.length) start = as[index]!;
    }
  }
  const [cu, cv] = [su / area, sv / area];
  const centroid: Vec3 = axis === "X+" ? [plane, cu, cv] : [cu, cv, plane];
  return {
    id: panelId(axis, plane, centroid, area),
    axis,
    plane,
    component,
    outline: unionRectangles(rects),
    area,
    centroid,
    cells: new Set(faces.map((face) => cellKey(face.i, face.j, face.k)))
  };
}
