export const DEFAULT_PAPER_SNAP_PERCENT = 0.025;

export interface PaperSnapGuide {
  baseX: number;
  baseZ: number;
  minY: number;
  width: number;
  height: number;
}

export interface PaperSnapGrid {
  origin: { x: number; y: number; z: number };
  step: { x: number; y: number; z: number };
}

export function derivePaperSnapGrid(
  guide: PaperSnapGuide,
  percentage = DEFAULT_PAPER_SNAP_PERCENT
): PaperSnapGrid {
  const safePercentage = Math.max(percentage, Number.EPSILON);
  return {
    origin: { x: guide.baseX, y: guide.minY, z: guide.baseZ },
    step: {
      x: guide.height * safePercentage,
      y: guide.width * safePercentage,
      z: guide.height * safePercentage
    }
  };
}

export function snapPositionToPaperGrid(
  position: { x: number; y: number; z: number },
  grid: PaperSnapGrid,
  axes: Array<"x" | "y" | "z"> = ["x", "y", "z"]
): { x: number; y: number; z: number } {
  return {
    x: axes.includes("x") ? snapCoordinate(position.x, grid.origin.x, grid.step.x) : position.x,
    y: axes.includes("y") ? snapCoordinate(position.y, grid.origin.y, grid.step.y) : position.y,
    z: axes.includes("z") ? snapCoordinate(position.z, grid.origin.z, grid.step.z) : position.z
  };
}

export function snapSizeToPaperGrid(
  size: { x: number; y: number; z: number },
  grid: PaperSnapGrid,
  axes: Array<"x" | "y" | "z"> = ["x", "y", "z"]
): { x: number; y: number; z: number } {
  return {
    x: axes.includes("x") ? snapDimension(size.x, grid.step.x) : size.x,
    y: axes.includes("y") ? snapDimension(size.y, grid.step.y) : size.y,
    z: axes.includes("z") ? snapDimension(size.z, grid.step.z) : size.z
  };
}

export function createParallelModuleLayout(
  grid: PaperSnapGrid,
  count = 3
): Array<{ position: { x: number; y: number; z: number }; size: { x: number; y: number; z: number } }> {
  const spacingSteps = 12;
  const paperCenterSteps = 1 / (DEFAULT_PAPER_SNAP_PERCENT * 2);
  const firstCenterSteps = paperCenterSteps - (Math.max(0, count - 1) * spacingSteps) / 2;
  const size = {
    x: grid.step.x * 12,
    y: grid.step.y * 6,
    z: grid.step.z * 12
  };
  return Array.from({ length: count }, (_, index) => ({
    size: { ...size },
    position: {
      x: grid.origin.x + grid.step.x * 6,
      y: grid.origin.y + grid.step.y * (firstCenterSteps + index * spacingSteps),
      z: grid.origin.z + grid.step.z * 6
    }
  }));
}

function snapCoordinate(value: number, origin: number, step: number): number {
  if (!Number.isFinite(step) || step <= 0) return value;
  return origin + Math.round((value - origin) / step) * step;
}

function snapDimension(value: number, step: number): number {
  if (!Number.isFinite(step) || step <= 0) return value;
  return Math.max(step, Math.round(value / step) * step);
}
