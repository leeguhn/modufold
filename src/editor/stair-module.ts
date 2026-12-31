export interface StairModuleState {
  min: { x: number; y: number; z: number };
  width: number;
  runRise: number;
  landingLength?: number;
  baseHeight?: number;
  stepCount: number;
  profile?: "stair" | "stepped-roof";
  orientationQuarterTurns?: QuarterTurn;
}

export type QuarterTurn = 0 | 1 | 2 | 3;

export interface StairStepLayout {
  stepIndex: number;
  size: { x: number; y: number; z: number };
  position: { x: number; y: number; z: number };
}

export interface StairProfilePoint {
  run: number;
  rise: number;
}

export interface StairEdgePoint {
  x: number;
  y: number;
  z: number;
}

export interface StairEdgeSegment {
  start: StairEdgePoint;
  end: StairEdgePoint;
}

export function layoutEqualStair(state: StairModuleState): StairStepLayout[] {
  const stepCount = clampStepCount(state.stepCount);
  const unit = state.runRise / stepCount;
  const landingLength = Math.max(0, state.landingLength ?? 0);
  const baseHeight = Math.max(0, state.baseHeight ?? 0);
  const totalRun = state.runRise + landingLength;
  const quarterTurns = normalizeQuarterTurns(state.orientationQuarterTurns ?? 0);
  const centerX = state.min.x + state.width / 2;
  const centerY = state.min.y + totalRun / 2;
  return Array.from({ length: stepCount }, (_, stepIndex) => {
    const height = baseHeight + unit * (stepIndex + 1);
    const isTopStep = stepIndex === stepCount - 1;
    const stepRun = unit + (isTopStep ? landingLength : 0);
    const localX = 0;
    const localY = unit * (stepIndex + 0.5) + (isTopStep ? landingLength / 2 : 0) - totalRun / 2;
    const rotated = rotatePlanPoint(localX, localY, quarterTurns);
    const swapsPlanAxes = quarterTurns % 2 === 1;
    return {
      stepIndex,
      size: {
        x: swapsPlanAxes ? stepRun : state.width,
        y: swapsPlanAxes ? state.width : stepRun,
        z: height
      },
      position: {
        x: centerX + rotated.x,
        y: centerY + rotated.y,
        z: state.min.z + height / 2
      }
    };
  });
}

export function stairEnvelope(state: StairModuleState): {
  min: StairModuleState["min"];
  max: { x: number; y: number; z: number };
} {
  const swapsPlanAxes = normalizeQuarterTurns(state.orientationQuarterTurns ?? 0) % 2 === 1;
  const isRoof = state.profile === "stepped-roof";
  const totalRun = isRoof
    ? state.runRise * 2
    : state.runRise + Math.max(0, state.landingLength ?? 0);
  const centerX = state.min.x + state.width / 2;
  const centerY = state.min.y + totalRun / 2;
  const extentX = swapsPlanAxes ? totalRun : state.width;
  const extentY = swapsPlanAxes ? state.width : totalRun;
  return {
    min: {
      x: centerX - extentX / 2,
      y: centerY - extentY / 2,
      z: state.min.z
    },
    max: {
      x: centerX + extentX / 2,
      y: centerY + extentY / 2,
      z: state.min.z + Math.max(0, state.baseHeight ?? 0) + state.runRise
    }
  };
}

export function resizeStairBaseWorldBoundary(
  state: StairModuleState,
  sign: -1 | 1,
  dimension: number
): StairModuleState {
  const initialEnvelope = stairEnvelope(state);
  const next: StairModuleState = {
    ...state,
    min: { ...state.min },
    baseHeight: Math.max(0, dimension - state.runRise)
  };
  const resizedEnvelope = stairEnvelope(next);
  const fixedSide = sign > 0 ? "min" : "max";
  next.min.z += initialEnvelope[fixedSide].z - resizedEnvelope[fixedSide].z;
  return next;
}

export function resizeStairWorldBoundary(
  state: StairModuleState,
  axis: "x" | "y" | "z",
  sign: -1 | 1,
  dimension: number
): StairModuleState {
  const initialEnvelope = stairEnvelope(state);
  const next: StairModuleState = {
    ...state,
    min: { ...state.min }
  };
  const quarterTurns = normalizeQuarterTurns(state.orientationQuarterTurns ?? 0);
  const swapsPlanAxes = quarterTurns % 2 === 1;
  const parameter = axis === "z"
    ? "runRise"
    : axis === "x"
      ? (swapsPlanAxes ? "totalRun" : "width")
      : (swapsPlanAxes ? "width" : "totalRun");

  if (parameter === "width") next.width = dimension;
  else if (parameter === "runRise") next.runRise = dimension;
  else if (state.profile === "stepped-roof") next.runRise = dimension / 2;
  else next.landingLength = Math.max(0, dimension - state.runRise);

  const resizedEnvelope = stairEnvelope(next);
  const fixedSide = sign > 0 ? "min" : "max";
  next.min[axis] += initialEnvelope[fixedSide][axis] - resizedEnvelope[fixedSide][axis];
  for (const otherAxis of (["x", "y", "z"] as const)) {
    if (otherAxis === axis) continue;
    if (state.profile === "stepped-roof" && axis !== "z" && otherAxis === "z") continue;
    const initialCenter = (initialEnvelope.min[otherAxis] + initialEnvelope.max[otherAxis]) / 2;
    const resizedCenter = (resizedEnvelope.min[otherAxis] + resizedEnvelope.max[otherAxis]) / 2;
    next.min[otherAxis] += initialCenter - resizedCenter;
  }
  return next;
}

export function resizeStairWorldBoundaryFromAnchor(
  state: StairModuleState,
  axis: "x" | "y" | "z",
  anchor: number,
  dimension: number
): StairModuleState {
  const next = resizeStairWorldBoundary(state, axis, 1, dimension);
  const envelope = stairEnvelope(next);
  next.min[axis] += anchor - envelope.min[axis];
  return next;
}

export function normalizeQuarterTurns(value: number): QuarterTurn {
  return (((Math.round(value) % 4) + 4) % 4) as QuarterTurn;
}

function rotatePlanPoint(x: number, y: number, quarterTurns: QuarterTurn): { x: number; y: number } {
  if (quarterTurns === 1) return { x: -y, y: x };
  if (quarterTurns === 2) return { x: -x, y: -y };
  if (quarterTurns === 3) return { x: y, y: -x };
  return { x, y };
}

export function normalizedStairProfile(
  stepCountValue: number,
  landingRatio = 0,
  baseRatio = 0
): StairProfilePoint[] {
  const stepCount = clampStepCount(stepCountValue);
  const unit = 1 / stepCount;
  const totalRun = 1 + Math.max(0, landingRatio);
  const base = Math.max(0, baseRatio);
  const profile: StairProfilePoint[] = [
    { run: 0, rise: 0 },
    { run: totalRun, rise: 0 },
    { run: totalRun, rise: base + 1 }
  ];
  for (let stepIndex = stepCount - 1; stepIndex >= 0; stepIndex -= 1) {
    profile.push({ run: stepIndex * unit, rise: base + (stepIndex + 1) * unit });
    if (stepIndex > 0) profile.push({ run: stepIndex * unit, rise: base + stepIndex * unit });
  }
  return profile;
}

export function normalizedStairEdgeSegments(
  stepCountValue: number,
  landingRatio = 0,
  baseRatio = 0
): StairEdgeSegment[] {
  const profile = normalizedStairProfile(stepCountValue, landingRatio, baseRatio);
  const totalRun = 1 + Math.max(0, landingRatio);
  const pointAtSide = (side: -0.5 | 0.5, point: StairProfilePoint): StairEdgePoint => ({
    x: side,
    y: point.run - totalRun / 2,
    z: point.rise
  });
  const segments: StairEdgeSegment[] = [];

  for (const side of [-0.5, 0.5] as const) {
    profile.forEach((point, index) => {
      const next = profile[(index + 1) % profile.length]!;
      segments.push({ start: pointAtSide(side, point), end: pointAtSide(side, next) });
    });
  }
  profile.forEach((point) => {
    segments.push({ start: pointAtSide(-0.5, point), end: pointAtSide(0.5, point) });
  });
  return segments;
}

export function clampStepCount(value: number): number {
  if (!Number.isFinite(value)) return 5;
  return Math.min(12, Math.max(2, Math.round(value)));
}
