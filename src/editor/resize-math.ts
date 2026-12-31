export interface ProjectedResizeCandidate<TAxis extends string> {
  axis: TAxis;
  screenX: number;
  screenY: number;
}

export function stabilizeProjectedScale(
  axisPixelsPerWorldUnit: number,
  screenPlanePixelsPerWorldUnit: number,
  minimumProjectionRatio = 0.6,
  absoluteMinimum = 0
): number {
  return Math.max(
    axisPixelsPerWorldUnit,
    screenPlanePixelsPerWorldUnit * minimumProjectionRatio,
    absoluteMinimum
  );
}

export function chooseResizeAxis<TAxis extends string>(
  dragX: number,
  dragY: number,
  candidates: ProjectedResizeCandidate<TAxis>[]
): TAxis | undefined {
  if (candidates.length === 0) return undefined;
  return candidates.reduce((best, candidate) =>
    Math.abs(candidate.screenX * dragX + candidate.screenY * dragY) >
    Math.abs(best.screenX * dragX + best.screenY * dragY)
      ? candidate
      : best
  ).axis;
}

export function solveBoundaryResize(
  initialDimension: number,
  boundarySign: -1 | 1,
  boundaryDelta: number,
  minimumDimension: number
): { dimension: number; clampedBoundaryDelta: number } {
  const dimension = Math.max(
    minimumDimension,
    initialDimension + boundarySign * boundaryDelta
  );
  return {
    dimension,
    clampedBoundaryDelta: boundarySign * (dimension - initialDimension)
  };
}
