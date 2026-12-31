import { clampStepCount, normalizeQuarterTurns, type QuarterTurn } from "./stair-module.ts";

export interface SteppedRoofState {
  min: { x: number; y: number; z: number };
  width: number;
  runRise: number;
  stepCount: number;
  baseHeight?: number;
  orientationQuarterTurns?: QuarterTurn;
}

export interface RoofStepLayout {
  stepIndex: number;
  side: "left" | "right";
  size: { x: number; y: number; z: number };
  position: { x: number; y: number; z: number };
}

export interface RoofProfilePoint {
  run: number;
  rise: number;
}

export interface RoofEdgePoint {
  x: number;
  y: number;
  z: number;
}

export interface RoofEdgeSegment {
  start: RoofEdgePoint;
  end: RoofEdgePoint;
}

function rotatePlanPoint(x: number, y: number, quarterTurns: QuarterTurn): { x: number; y: number } {
  if (quarterTurns === 1) return { x: -y, y: x };
  if (quarterTurns === 2) return { x: -x, y: -y };
  if (quarterTurns === 3) return { x: y, y: -x };
  return { x, y };
}

export function layoutSteppedRoof(state: SteppedRoofState): RoofStepLayout[] {
  const stepCount = clampStepCount(state.stepCount);
  const unit = state.runRise / stepCount;
  const centerX = state.min.x + state.width / 2;
  const centerY = state.min.y + state.runRise;
  const quarterTurns = normalizeQuarterTurns(state.orientationQuarterTurns ?? 0);
  const swapsPlanAxes = quarterTurns % 2 === 1;
  const baseHeight = Math.max(0, state.baseHeight ?? 0);
  const result: RoofStepLayout[] = [];

  for (const side of ["left", "right"] as const) {
    for (let sideStepIndex = 0; sideStepIndex < stepCount; sideStepIndex += 1) {
      const height = baseHeight + unit * (sideStepIndex + 1);
      const localY = side === "left"
        ? -state.runRise + unit * (sideStepIndex + 0.5)
        : state.runRise - unit * (sideStepIndex + 0.5);
      const rotated = rotatePlanPoint(0, localY, quarterTurns);
      result.push({
        stepIndex: result.length,
        side,
        size: {
          x: swapsPlanAxes ? unit : state.width,
          y: swapsPlanAxes ? state.width : unit,
          z: height
        },
        position: {
          x: centerX + rotated.x,
          y: centerY + rotated.y,
          z: state.min.z + height / 2
        }
      });
    }
  }
  return result;
}

export function normalizedSteppedRoofProfile(stepCountValue: number, baseRatio = 0): RoofProfilePoint[] {
  const stepCount = clampStepCount(stepCountValue);
  const unit = 1 / stepCount;
  const base = Math.max(0, baseRatio);
  const profile: RoofProfilePoint[] = [
    { run: 0, rise: 0 },
    { run: 2, rise: 0 }
  ];
  for (let index = 1; index <= stepCount; index += 1) {
    profile.push({ run: 2 - (index - 1) * unit, rise: base + index * unit });
    profile.push({ run: 2 - index * unit, rise: base + index * unit });
  }
  for (let index = stepCount; index >= 1; index -= 1) {
    profile.push({ run: (index - 1) * unit, rise: base + index * unit });
    profile.push({ run: (index - 1) * unit, rise: base + (index - 1) * unit });
  }
  return profile;
}

export function normalizedSteppedRoofEdgeSegments(stepCountValue: number, baseRatio = 0): RoofEdgeSegment[] {
  return normalizedRoofEdgeSegments(normalizedSteppedRoofProfile(stepCountValue, baseRatio));
}

function normalizedRoofEdgeSegments(profile: RoofProfilePoint[]): RoofEdgeSegment[] {
  const pointAtSide = (side: -0.5 | 0.5, point: RoofProfilePoint): RoofEdgePoint => ({
    x: side,
    y: point.run - 1,
    z: point.rise
  });
  const segments: RoofEdgeSegment[] = [];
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
