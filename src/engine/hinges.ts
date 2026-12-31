/** Y-directed hinges between panels and the two card bases (`hinges.build_hinges`). */
import { sha1Hex } from "./hash.ts";
import { TOLERANCE } from "./input.ts";
import type { Vec3 } from "./math.ts";
import { cellKey, quantize, type Panel } from "./panels.ts";
import type { SolidGrid } from "./solid-grid.ts";

export type HingeKind = "FRONT_BASE" | "INTERNAL_XZ" | "BACK_BASE";
export const FRONT_BASE = "FRONT_BASE";
export const BACK_BASE = "BACK_BASE";

export interface Hinge {
  id: string;
  kind: HingeKind;
  nodeA: string;
  nodeB: string;
  start: Vec3;
  end: Vec3;
  length: number;
  foldLevel: number;
  foldSign: "INWARD" | "OUTWARD";
}

export interface HingeResult { hinges: Hinge[]; depths: Map<string, number>; diagnostics: string[] }

interface RawHinge { kind: HingeKind; nodeA: string; nodeB: string; start: Vec3; end: Vec3 }

function hingeId(raw: RawHinge): string {
  const nodes = [raw.nodeA, raw.nodeB].sort();
  const signature = [raw.kind, nodes[0], nodes[1], ...raw.start, ...raw.end].map((part, index) =>
    index < 3 ? String(part) : String(quantize(part as number, TOLERANCE))).join("|");
  return `hinge_${sha1Hex(signature).slice(0, 10)}`;
}

function assignDepths(raw: RawHinge[]): { depths: Map<string, number>; diagnostics: string[] } {
  const adjacency = new Map<string, Set<string>>();
  const link = (a: string, b: string) => {
    if (!adjacency.has(a)) adjacency.set(a, new Set());
    adjacency.get(a)!.add(b);
  };
  for (const hinge of raw) { link(hinge.nodeA, hinge.nodeB); link(hinge.nodeB, hinge.nodeA); }
  const depths = new Map<string, number>([[FRONT_BASE, 0]]);
  const diagnostics: string[] = [];
  const queue = [FRONT_BASE];
  while (queue.length > 0) {
    const node = queue.shift()!;
    for (const neighbor of adjacency.get(node) ?? []) {
      const candidate = depths.get(node)! + 1;
      if (!depths.has(neighbor)) {
        depths.set(neighbor, candidate);
        queue.push(neighbor);
      } else if ((depths.get(neighbor)! - candidate) % 2 !== 0) {
        diagnostics.push(`Fold parity conflict between ${node} and ${neighbor}.`);
      }
    }
  }
  for (const node of adjacency.keys()) {
    if (!depths.has(node)) diagnostics.push(`Hinge node ${node} is disconnected from FRONT_BASE.`);
  }
  return { depths, diagnostics };
}

const KIND_ORDER: Record<HingeKind, number> = { FRONT_BASE: 0, INTERNAL_XZ: 1, BACK_BASE: 2 };

export function buildHinges(grid: SolidGrid, panels: Panel[]): HingeResult {
  const xPanelOf = new Map<string, string>();
  const zPanelOf = new Map<string, string>();
  for (const panel of panels) for (const key of panel.cells) (panel.axis === "X+" ? xPanelOf : zPanelOf).set(key, panel.id);
  const xFace = (i: number, j: number, k: number) => xPanelOf.get(cellKey(i, j, k));
  const zFace = (i: number, j: number, k: number) => zPanelOf.get(cellKey(i, j, k));

  // Hinge pieces per grid line (i, k) and Y cell j; contiguous pieces with the same nodes join.
  const raw: RawHinge[] = [];
  for (let i = 0; i <= grid.nx; i += 1) for (let k = 0; k <= grid.nz; k += 1) {
    let open: { kind: HingeKind; nodeA: string; nodeB: string; j0: number } | undefined;
    const close = (j: number) => {
      if (!open) return;
      raw.push({ kind: open.kind, nodeA: open.nodeA, nodeB: open.nodeB,
        start: [grid.xs[i]!, grid.ys[open.j0]!, grid.zs[k]!], end: [grid.xs[i]!, grid.ys[j]!, grid.zs[k]!] });
      open = undefined;
    };
    for (let j = 0; j <= grid.ny; j += 1) {
      let piece: { kind: HingeKind; nodeA: string; nodeB: string } | undefined;
      if (j < grid.ny) {
        const a = grid.occupied(i - 1, j, k - 1), b = grid.occupied(i, j, k - 1);
        const c = grid.occupied(i - 1, j, k), d = grid.occupied(i, j, k);
        if (a && !b && !c) {
          const [xp, zp] = [xFace(i - 1, j, k - 1), zFace(i - 1, j, k - 1)];
          if (xp && zp) piece = { kind: "INTERNAL_XZ", nodeA: xp, nodeB: zp };
        } else if (a && b && c && !d) {
          const [xp, zp] = [xFace(i - 1, j, k), zFace(i, j, k - 1)];
          if (xp && zp) piece = { kind: "INTERNAL_XZ", nodeA: xp, nodeB: zp };
        } else if (k === 0 && c && !d) {
          const xp = xFace(i - 1, j, 0);
          if (xp) piece = { kind: "FRONT_BASE", nodeA: FRONT_BASE, nodeB: xp };
        } else if (i === 0 && b && !d) {
          const zp = zFace(0, j, k - 1);
          if (zp) piece = { kind: "BACK_BASE", nodeA: BACK_BASE, nodeB: zp };
        }
      }
      if (open && (!piece || piece.kind !== open.kind || piece.nodeA !== open.nodeA || piece.nodeB !== open.nodeB)) close(j);
      if (piece && !open) open = { ...piece, j0: j };
    }
  }

  const { depths, diagnostics } = assignDepths(raw);
  const hinges = raw.map((item): Hinge => {
    const foldLevel = Math.max(depths.get(item.nodeA) ?? 0, depths.get(item.nodeB) ?? 0);
    return {
      ...item,
      id: hingeId(item),
      length: item.end[1] - item.start[1],
      foldLevel,
      foldSign: foldLevel % 2 === 1 ? "INWARD" : "OUTWARD"
    };
  });
  hinges.sort((p, q) => p.foldLevel - q.foldLevel || KIND_ORDER[p.kind] - KIND_ORDER[q.kind]
    || quantize(p.start[1], TOLERANCE) - quantize(q.start[1], TOLERANCE) || (p.id < q.id ? -1 : p.id > q.id ? 1 : 0));
  return { hinges, depths, diagnostics };
}
