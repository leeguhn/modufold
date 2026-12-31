export type SnapAxis = "x" | "y" | "z";

export interface SnapVector3 {
  x: number;
  y: number;
  z: number;
}

export interface SnapBounds3 {
  min: SnapVector3;
  max: SnapVector3;
}

export interface PlaneTranslationSnap {
  delta: SnapVector3;
  snappedAxes: SnapAxis[];
  alignments: SnapAlignment[];
}

export interface SnapAlignment {
  axis: SnapAxis;
  coordinate: number;
  kind: "edge" | "center" | "midpoint";
  movingBounds: SnapBounds3;
  targetBounds: SnapBounds3;
  secondaryTargetBounds?: SnapBounds3;
  translationResponse?: SnapBounds3;
}

export interface SnapMidpointReferencePair {
  firstCoordinate: number;
  secondCoordinate: number;
  firstBounds: SnapBounds3;
  secondBounds: SnapBounds3;
}

export interface CenterTranslationSnap extends PlaneTranslationSnap {}

export interface BoundarySnap {
  boundary: number;
  dimension: number;
  snapped: boolean;
}

export function snapBoundsToNearbyPlanes(
  moving: SnapBounds3,
  targets: readonly SnapBounds3[],
  axes: readonly SnapAxis[],
  thresholds: SnapVector3,
  translationResponse?: SnapBounds3
): PlaneTranslationSnap {
  return snapBoundSetsToNearbyPlanes(
    [moving],
    targets,
    axes,
    thresholds,
    translationResponse ? [translationResponse] : undefined
  );
}

/**
 * Snap compound modules by comparing every member plane. Repeated alignments
 * outrank a closer one-off match so equal stair steps settle onto one shared
 * module grid instead of aligning only their outer envelopes.
 */
export function snapBoundSetsToNearbyPlanes(
  movingBounds: readonly SnapBounds3[],
  targets: readonly SnapBounds3[],
  axes: readonly SnapAxis[],
  thresholds: SnapVector3,
  translationResponses?: readonly SnapBounds3[]
): PlaneTranslationSnap {
  const delta: SnapVector3 = { x: 0, y: 0, z: 0 };
  const snappedAxes: SnapAxis[] = [];
  const alignments: SnapAlignment[] = [];

  for (const axis of axes) {
    const threshold = Math.max(0, thresholds[axis]);
    const candidates = new Map<string, {
      delta: number;
      support: number;
      coordinate: number;
      movingBounds: SnapBounds3;
      targetBounds: SnapBounds3;
      translationResponse?: SnapBounds3;
    }>();
    for (let movingIndex = 0; movingIndex < movingBounds.length; movingIndex += 1) {
      const moving = movingBounds[movingIndex]!;
      const response = translationResponses?.[movingIndex];
      for (const target of targets) {
        const movingPlanes = [
          { coordinate: moving.min[axis], response: response?.min[axis] ?? 1 },
          { coordinate: moving.max[axis], response: response?.max[axis] ?? 1 }
        ];
        for (const movingPlane of movingPlanes) {
          if (Math.abs(movingPlane.response) <= 1e-9) continue;
          for (const targetPlane of [target.min[axis], target.max[axis]]) {
            const candidate = (targetPlane - movingPlane.coordinate) / movingPlane.response;
            if (Math.abs(candidate) > threshold + 1e-9) continue;
            const key = candidate.toFixed(8);
            const current = candidates.get(key);
            if (current) current.support += 1;
            else candidates.set(key, {
              delta: candidate,
              support: 1,
              coordinate: targetPlane,
              movingBounds: moving,
              targetBounds: target,
              translationResponse: response
            });
          }
        }
      }
    }
    const best = [...candidates.values()].sort((first, second) =>
      second.support - first.support || Math.abs(first.delta) - Math.abs(second.delta)
    )[0];
    if (best) {
      delta[axis] = best.delta;
      snappedAxes.push(axis);
      alignments.push({
        axis,
        coordinate: best.coordinate,
        kind: "edge",
        movingBounds: best.movingBounds,
        targetBounds: best.targetBounds,
        translationResponse: best.translationResponse
      });
    }
  }

  return { delta, snappedAxes, alignments };
}

/**
 * Align the center of one semantic module envelope with the center of a peer
 * envelope. A bounds center is also the exact midpoint between its two outer
 * planes, so this covers both center alignment and equidistant placement.
 */
export function snapBoundsToNearbyCenters(
  moving: SnapBounds3,
  targets: readonly SnapBounds3[],
  axes: readonly SnapAxis[],
  thresholds: SnapVector3,
  translationResponse?: SnapBounds3
): CenterTranslationSnap {
  const delta: SnapVector3 = { x: 0, y: 0, z: 0 };
  const snappedAxes: SnapAxis[] = [];
  const alignments: SnapAlignment[] = [];

  for (const axis of axes) {
    const threshold = Math.max(0, thresholds[axis]);
    const movingCenter = (moving.min[axis] + moving.max[axis]) / 2;
    const centerResponse = (
      (translationResponse?.min[axis] ?? 1) + (translationResponse?.max[axis] ?? 1)
    ) / 2;
    if (Math.abs(centerResponse) <= 1e-9) continue;
    let best: { delta: number; coordinate: number; target: SnapBounds3 } | null = null;
    for (const target of targets) {
      const coordinate = (target.min[axis] + target.max[axis]) / 2;
      const candidate = (coordinate - movingCenter) / centerResponse;
      if (Math.abs(candidate) > threshold + 1e-9) continue;
      if (!best || Math.abs(candidate) < Math.abs(best.delta) - 1e-9) {
        best = { delta: candidate, coordinate, target };
      }
    }
    if (!best) continue;
    delta[axis] = best.delta;
    snappedAxes.push(axis);
    alignments.push({
      axis,
      coordinate: best.coordinate,
      kind: "center",
      movingBounds: moving,
      targetBounds: best.target,
      translationResponse
    });
  }

  return { delta, snappedAxes, alignments };
}

/**
 * Place a module center on the midpoint of the clear gap between two peer
 * module edges. Overlapping peer envelopes do not define a usable gap.
 */
export function snapBoundsToNearbyMidpoints(
  moving: SnapBounds3,
  targets: readonly SnapBounds3[],
  axes: readonly SnapAxis[],
  thresholds: SnapVector3,
  translationResponse?: SnapBounds3
): PlaneTranslationSnap {
  const delta: SnapVector3 = { x: 0, y: 0, z: 0 };
  const snappedAxes: SnapAxis[] = [];
  const alignments: SnapAlignment[] = [];

  for (const axis of axes) {
    const threshold = Math.max(0, thresholds[axis]);
    const movingCenter = (moving.min[axis] + moving.max[axis]) / 2;
    const centerResponse = (
      (translationResponse?.min[axis] ?? 1) + (translationResponse?.max[axis] ?? 1)
    ) / 2;
    if (Math.abs(centerResponse) <= 1e-9) continue;
    let best: {
      delta: number;
      coordinate: number;
      lower: SnapBounds3;
      upper: SnapBounds3;
    } | null = null;

    for (let firstIndex = 0; firstIndex < targets.length; firstIndex += 1) {
      for (let secondIndex = firstIndex + 1; secondIndex < targets.length; secondIndex += 1) {
        const first = targets[firstIndex]!;
        const second = targets[secondIndex]!;
        const firstCenter = (first.min[axis] + first.max[axis]) / 2;
        const secondCenter = (second.min[axis] + second.max[axis]) / 2;
        const lower = firstCenter <= secondCenter ? first : second;
        const upper = firstCenter <= secondCenter ? second : first;
        if (lower.max[axis] > upper.min[axis] + 1e-9) continue;
        const coordinate = (lower.max[axis] + upper.min[axis]) / 2;
        const candidate = (coordinate - movingCenter) / centerResponse;
        if (Math.abs(candidate) > threshold + 1e-9) continue;
        if (!best || Math.abs(candidate) < Math.abs(best.delta) - 1e-9) {
          best = { delta: candidate, coordinate, lower, upper };
        }
      }
    }

    if (!best) continue;
    delta[axis] = best.delta;
    snappedAxes.push(axis);
    alignments.push({
      axis,
      coordinate: best.coordinate,
      kind: "midpoint",
      movingBounds: moving,
      targetBounds: best.lower,
      secondaryTargetBounds: best.upper,
      translationResponse
    });
  }

  return { delta, snappedAxes, alignments };
}

/**
 * Place a module center midway between two explicit references. This supports
 * relationships such as a paper edge and the center of another module, which
 * cannot be expressed as the clear gap between two bounding boxes.
 */
export function snapBoundsToReferenceMidpoints(
  moving: SnapBounds3,
  references: Partial<Record<SnapAxis, readonly SnapMidpointReferencePair[]>>,
  axes: readonly SnapAxis[],
  thresholds: SnapVector3,
  translationResponse?: SnapBounds3
): PlaneTranslationSnap {
  const delta: SnapVector3 = { x: 0, y: 0, z: 0 };
  const snappedAxes: SnapAxis[] = [];
  const alignments: SnapAlignment[] = [];

  for (const axis of axes) {
    const threshold = Math.max(0, thresholds[axis]);
    const movingCenter = (moving.min[axis] + moving.max[axis]) / 2;
    const centerResponse = (
      (translationResponse?.min[axis] ?? 1) + (translationResponse?.max[axis] ?? 1)
    ) / 2;
    if (Math.abs(centerResponse) <= 1e-9) continue;
    let best: { delta: number; coordinate: number; pair: SnapMidpointReferencePair } | null = null;
    for (const pair of references[axis] ?? []) {
      const coordinate = (pair.firstCoordinate + pair.secondCoordinate) / 2;
      const candidate = (coordinate - movingCenter) / centerResponse;
      if (Math.abs(candidate) > threshold + 1e-9) continue;
      if (!best || Math.abs(candidate) < Math.abs(best.delta) - 1e-9) {
        best = { delta: candidate, coordinate, pair };
      }
    }
    if (!best) continue;
    delta[axis] = best.delta;
    snappedAxes.push(axis);
    alignments.push({
      axis,
      coordinate: best.coordinate,
      kind: "midpoint",
      movingBounds: moving,
      targetBounds: best.pair.firstBounds,
      secondaryTargetBounds: best.pair.secondBounds,
      translationResponse
    });
  }

  return { delta, snappedAxes, alignments };
}

export function snapMovingBoundaryToNearbyPlane(
  fixedBoundary: number,
  movingBoundary: number,
  direction: -1 | 1,
  targetBounds: readonly SnapBounds3[],
  axis: SnapAxis,
  threshold: number,
  minimumDimension: number
): BoundarySnap {
  let bestBoundary: number | null = null;
  for (const target of targetBounds) {
    for (const plane of [target.min[axis], target.max[axis]]) {
      const dimension = direction * (plane - fixedBoundary);
      if (dimension < minimumDimension - 1e-9) continue;
      if (Math.abs(plane - movingBoundary) > threshold + 1e-9) continue;
      if (
        bestBoundary === null ||
        Math.abs(plane - movingBoundary) < Math.abs(bestBoundary - movingBoundary) - 1e-9
      ) {
        bestBoundary = plane;
      }
    }
  }

  if (bestBoundary === null) {
    return {
      boundary: movingBoundary,
      dimension: Math.max(minimumDimension, direction * (movingBoundary - fixedBoundary)),
      snapped: false
    };
  }
  return {
    boundary: bestBoundary,
    dimension: direction * (bestBoundary - fixedBoundary),
    snapped: true
  };
}
