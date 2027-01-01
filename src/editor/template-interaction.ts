import type { AxisName } from "./translation-gizmo.ts";

/**
 * Geometry of the flat template, used to turn a pointer on the sheet into the
 * same face handle the 3D views use.
 *
 * The engine fills every module back to the wall and down to the ground, so
 * each panel lies on a surface that only steps outward and downward. Unfolded,
 * a world point therefore lands at one place on the sheet:
 *
 *   across the sheet (screen right) = world Y
 *   down the sheet (screen down)    = (x - wall) - (z - ground)
 *
 * so +X runs down the sheet, +Z runs up it, and Y runs across it.
 */
export const TEMPLATE_AXIS_DIRECTION: Readonly<Record<AxisName, { x: number; y: number }>> = {
  x: { x: 0, y: 1 },
  y: { x: 1, y: 0 },
  z: { x: 0, y: -1 }
};

export interface TemplateFrame {
  baseX: number;
  baseZ: number;
  centerY: number;
  inputScale: number;
}

/** A position on the sheet in semantic units: `across` is world Y, `down` is depth minus height. */
export interface SheetPoint {
  across: number;
  down: number;
}

/** World bounds of one engine source: an ordinary box, or one step of a stair or roof. */
export interface TemplateSolid {
  id: string;
  min: { x: number; y: number; z: number };
  max: { x: number; y: number; z: number };
}

const TOLERANCE = 1e-2;

/** Converts unrotated template drawing coordinates (SVG y points down) to a sheet point. */
export function sheetPointFromTemplate(x: number, y: number, frame: TemplateFrame): SheetPoint {
  return { across: frame.centerY - y / frame.inputScale, down: x / frame.inputScale };
}

export function templateFromSheetPoint(point: SheetPoint, frame: TemplateFrame): { x: number; y: number } {
  return { x: point.down * frame.inputScale, y: (frame.centerY - point.across) * frame.inputScale };
}

export function sheetPointFromWorld(
  point: { x: number; y: number; z: number },
  frame: TemplateFrame
): SheetPoint {
  return { across: point.y, down: (point.x - frame.baseX) - (point.z - frame.baseZ) };
}

/** World axis of a flattened panel's deployed normal, read from the engine's panel id. */
export function templatePanelNormalAxis(panelId: string): "x" | "z" | null {
  const match = /^panel_([XZ])\+_/.exec(panelId);
  return match ? (match[1]!.toLowerCase() as "x" | "z") : null;
}

/**
 * Finds which source of a flattened panel is under a sheet point. A panel
 * merges coplanar neighbors, so its source list alone can name several
 * modules. Sources that contain the point win over sources whose filled
 * support reaches it, as the nearest surface does in the 3D views.
 */
export function templateSolidAtPoint<T extends TemplateSolid>(
  normalAxis: "x" | "z",
  point: SheetPoint,
  solids: readonly T[],
  frame: TemplateFrame
): T | null {
  let best: { solid: T; gap: number } | null = null;
  for (const solid of solids) {
    if (point.across < solid.min.y - TOLERANCE || point.across > solid.max.y + TOLERANCE) continue;
    const free = normalAxis === "x" ? "z" : "x";
    const value = normalAxis === "x"
      ? frame.baseZ + (solid.max.x - frame.baseX) - point.down
      : frame.baseX + (solid.max.z - frame.baseZ) + point.down;
    if (value > solid.max[free] + TOLERANCE) continue;
    const gap = Math.max(0, solid.min[free] - value);
    if (!best || gap < best.gap - TOLERANCE) best = { solid, gap };
  }
  return best?.solid ?? null;
}

/** Whether a module in front folds over a point of a front (X) surface, so the sheet shows that module there. */
export function templatePointIsCovered(
  point: { x: number; y: number; z: number },
  solids: readonly TemplateSolid[]
): boolean {
  return solids.some(({ min, max }) =>
    max.x > point.x + TOLERANCE && max.z > point.z && min.y < point.y && max.y > point.y
  );
}

/** Whether any part of an opening cuts a surface the sheet shows: a module's front, or the wall. */
export function templateOpeningIsVisible(
  bounds: { min: { x: number; y: number; z: number }; max: { y: number; z: number } },
  solids: readonly TemplateSolid[],
  frame: TemplateFrame
): boolean {
  const { min, max } = bounds;
  const onWall = Math.abs(min.x - frame.baseX) <= TOLERANCE;
  const samples = [0.05, 0.275, 0.5, 0.725, 0.95];
  return samples.some((across) => samples.some((up) => {
    const point = { x: min.x, y: min.y + (max.y - min.y) * across, z: min.z + (max.z - min.z) * up };
    const onSurface = onWall || solids.some((solid) =>
      Math.abs(solid.max.x - point.x) <= TOLERANCE
      && solid.max.z > point.z && solid.min.y < point.y && solid.max.y > point.y
    );
    return onSurface && point.z > frame.baseZ && !templatePointIsCovered(point, solids);
  }));
}

/** Which Y boundary of `bounds` a line at `across` lies on, if any. */
export function templateSideBoundary(
  across: number,
  bounds: { min: { y: number }; max: { y: number } }
): -1 | 1 | null {
  if (Math.abs(across - bounds.min.y) <= TOLERANCE) return -1;
  if (Math.abs(across - bounds.max.y) <= TOLERANCE) return 1;
  return null;
}

/**
 * The world Y side a stair line belongs to. The ends of the module are its end
 * faces. When a stair climbs across the sheet, every line between them is a
 * riser, which moves with the riser side. Lines inside a roof move only part
 * of a drag, so they are not handles.
 */
export function templateStairSideBoundary(
  across: number,
  envelope: { min: { y: number }; max: { y: number } },
  orientationQuarterTurns: number,
  isRoof: boolean
): -1 | 1 | null {
  const end = templateSideBoundary(across, envelope);
  if (end) return end;
  const quarterTurns = ((Math.round(orientationQuarterTurns) % 4) + 4) % 4;
  if (isRoof || quarterTurns % 2 === 1) return null;
  if (across < envelope.min.y || across > envelope.max.y) return null;
  return quarterTurns === 0 ? -1 : 1;
}

/** Expresses a world-axis boundary in the frame of a box rotated about Z. */
export function worldBoundaryToLocal(
  worldAxis: AxisName,
  worldSign: -1 | 1,
  orientationQuarterTurns: number
): { axis: AxisName; sign: -1 | 1 } {
  if (worldAxis === "z") return { axis: "z", sign: worldSign };
  const quarterTurns = ((Math.round(orientationQuarterTurns) % 4) + 4) % 4;
  // Local coordinates of the world unit vector: R(-quarterTurns * 90deg) applied to it.
  const angle = -quarterTurns * Math.PI / 2;
  const worldX = worldAxis === "x" ? worldSign : 0;
  const worldY = worldAxis === "y" ? worldSign : 0;
  const localX = Math.round(worldX * Math.cos(angle) - worldY * Math.sin(angle));
  const localY = Math.round(worldX * Math.sin(angle) + worldY * Math.cos(angle));
  return localX !== 0
    ? { axis: "x", sign: localX > 0 ? 1 : -1 }
    : { axis: "y", sign: localY > 0 ? 1 : -1 };
}

export function templateUnitsPerRenderedPixel(
  renderedWidth: number,
  renderedHeight: number,
  viewBoxWidth: number,
  viewBoxHeight: number
): number {
  const renderedUnitsPerTemplateUnit = Math.min(
    renderedWidth / viewBoxWidth,
    renderedHeight / viewBoxHeight
  );
  return Number.isFinite(renderedUnitsPerTemplateUnit) && renderedUnitsPerTemplateUnit > 0
    ? 1 / renderedUnitsPerTemplateUnit
    : 0;
}
