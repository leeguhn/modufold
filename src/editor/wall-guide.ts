export const A4_LONG_MM = 297;
export const A4_SHORT_MM = 210;
export const A4_WALL_HEIGHT_MM = A4_LONG_MM / 2;
export const PAPER_CLEARANCE_SCALE = Math.sqrt(1.5);

export interface WallGuideBounds {
  min: { x: number; y: number; z: number };
  max: { x: number; y: number; z: number };
}

export interface AuthoringFrame {
  baseX: number;
  baseZ: number;
  centerY?: number;
}

export function deriveA4WallGuide(
  bounds: WallGuideBounds,
  frame: AuthoringFrame = { baseX: bounds.min.x, baseZ: bounds.min.z }
): {
  baseX: number;
  baseZ: number;
  minY: number;
  maxY: number;
  maxZ: number;
  maxX: number;
  width: number;
  height: number;
  inputScale: number;
} {
  const { baseX, baseZ } = frame;
  const xExtent = Math.max(bounds.max.x - baseX, 1);
  const zExtent = Math.max(bounds.max.z - baseZ, 1);
  const yExtent = Math.max(bounds.max.y - bounds.min.y, 1);
  const inputScale = Math.min(
    (A4_WALL_HEIGHT_MM / PAPER_CLEARANCE_SCALE) / Math.max(xExtent, zExtent),
    (A4_SHORT_MM / PAPER_CLEARANCE_SCALE) / yExtent
  );
  const width = A4_SHORT_MM / inputScale;
  const height = A4_WALL_HEIGHT_MM / inputScale;
  const centerY = frame.centerY ?? (bounds.min.y + bounds.max.y) / 2;
  const minY = centerY - width / 2;

  return {
    baseX,
    baseZ,
    minY,
    maxY: minY + width,
    maxZ: baseZ + height,
    maxX: baseX + height,
    width,
    height,
    inputScale
  };
}
