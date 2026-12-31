/** Rectangle and arch openings cut through X+ panels (`planar_cut_fragments`). */
import { TOLERANCE, type FittedCut } from "./input.ts";
import type { Panel } from "./panels.ts";
import { bounds, centroid, difference, type MultiPolygon, type Polygon, type Ring } from "./polygon.ts";

export const ARCH_SEGMENTS = 64;

export abstract class Opening {
  readonly cut: FittedCut;

  constructor(cut: FittedCut) {
    this.cut = cut;
  }

  /** Counter-clockwise outline in the cut's own plane, centred on (0, 0), closed. */
  abstract outline(): Ring;

  bounds(): [number, number, number, number] {
    return [-this.cut.width / 2, -this.cut.height / 2, this.cut.width / 2, this.cut.height / 2];
  }

  /** The outline moved so its centre sits at (u, v). */
  placed(u: number, v: number, map: (du: number, dv: number) => [number, number] = (du, dv) => [du, dv]): Polygon {
    return [this.outline().map(([du, dv]) => {
      const [mu, mv] = map(du, dv);
      return [u + mu, v + mv] as [number, number];
    })];
  }
}

export class RectangleOpening extends Opening {
  outline(): Ring {
    const [w, h] = [this.cut.width / 2, this.cut.height / 2];
    return [[-w, -h], [w, -h], [w, h], [-w, h], [-w, -h]];
  }
}

export interface ArcDefinition { center: [number, number]; radius: number; startAngle: number; endAngle: number }

export class ArchOpening extends Opening {
  /** The three-point arc through left spring, apex and right spring; angles run right (start) to left (end). */
  get arc(): ArcDefinition {
    const halfWidth = this.cut.width / 2;
    const top = this.cut.height / 2;
    const spring = top - this.cut.rise;
    const centerV = (top * top - spring * spring - halfWidth * halfWidth) / (2 * (top - spring));
    let left = Math.atan2(spring - centerV, -halfWidth);
    if (left < 0) left += 2 * Math.PI;
    return { center: [0, centerV], radius: top - centerV, startAngle: Math.atan2(spring - centerV, halfWidth), endAngle: left };
  }

  outline(): Ring {
    const [w, h] = [this.cut.width / 2, this.cut.height / 2];
    const spring = h - this.cut.rise;
    const { center, radius, startAngle, endAngle } = this.arc;
    const ring: Ring = [[-w, -h], [w, -h], [w, spring]];
    for (let step = 1; step < ARCH_SEGMENTS; step += 1) {
      const angle = startAngle + ((endAngle - startAngle) * step) / ARCH_SEGMENTS;
      ring.push(step * 2 === ARCH_SEGMENTS ? [0, h] : [center[0] + radius * Math.cos(angle), center[1] + radius * Math.sin(angle)]);
    }
    ring.push([-w, spring], [-w, -h]);
    return ring;
  }
}

export function openingFor(cut: FittedCut): Opening {
  return cut.primitive === "arch-cut" ? new ArchOpening(cut) : new RectangleOpening(cut);
}

/** Each panel's fragments (one Polygon per fragment), sorted by centroid (u, then v). */
export function cutPanels(panels: Panel[], cuts: FittedCut[]): Map<string, MultiPolygon> {
  const result = new Map<string, MultiPolygon>();
  for (const panel of panels) {
    let fragments: MultiPolygon = panel.outline;
    for (const cut of cuts) {
      if (cut.target === "host-wall" || panel.axis !== "X+" || Math.abs(panel.plane - cut.x) > TOLERANCE * 10) continue;
      const opening = openingFor(cut);
      const [ou0, ov0, ou1, ov1] = opening.bounds();
      const hole: MultiPolygon = [opening.placed(cut.y, cut.z)];
      fragments = fragments.flatMap((fragment) => {
        const [u0, v0, u1, v1] = bounds([fragment]);
        const overlaps = cut.y + ou1 > u0 + TOLERANCE && cut.y + ou0 < u1 - TOLERANCE
          && cut.z + ov1 > v0 + TOLERANCE && cut.z + ov0 < v1 - TOLERANCE;
        return overlaps ? difference([fragment], hole) : [fragment];
      });
    }
    const keyed = fragments.map((fragment) => ({ fragment, at: centroid([fragment]) }));
    keyed.sort((a, b) => a.at[0] - b.at[0] || a.at[1] - b.at[1]);
    result.set(panel.id, keyed.map((item) => item.fragment));
  }
  return result;
}
