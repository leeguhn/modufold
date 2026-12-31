import type { AxisName } from "./translation-gizmo.ts";

export interface ScalePoint { x: number; y: number; z: number }
export interface ScaleBounds { min: ScalePoint; max: ScalePoint }
export type ScaleAnchor = Record<AxisName, -1 | 0 | 1>;

export function scalePivot(bounds: ScaleBounds, anchor: ScaleAnchor): ScalePoint {
  return {
    x: pivotCoordinate(bounds, anchor, "x"),
    y: pivotCoordinate(bounds, anchor, "y"),
    z: pivotCoordinate(bounds, anchor, "z")
  };
}

export function maximumScaleFactor(bounds: ScaleBounds, pivot: ScalePoint, limits: ScaleBounds): number {
  let maximum = Number.POSITIVE_INFINITY;
  for (const axis of ["x", "y", "z"] as const) {
    const negativeSpan = pivot[axis] - bounds.min[axis];
    const positiveSpan = bounds.max[axis] - pivot[axis];
    if (negativeSpan > 0) maximum = Math.min(maximum, (pivot[axis] - limits.min[axis]) / negativeSpan);
    if (positiveSpan > 0) maximum = Math.min(maximum, (limits.max[axis] - pivot[axis]) / positiveSpan);
  }
  return Math.max(0, maximum);
}

export function scalePoint(point: ScalePoint, pivot: ScalePoint, factor: number): ScalePoint {
  return {
    x: pivot.x + (point.x - pivot.x) * factor,
    y: pivot.y + (point.y - pivot.y) * factor,
    z: pivot.z + (point.z - pivot.z) * factor
  };
}

export function verticalScaleValue(
  clientY: number,
  top: number,
  height: number,
  minimum: number,
  maximum: number,
  step: number
): number {
  if (height <= 0 || maximum <= minimum || step <= 0) return minimum;
  const fraction = Math.min(1, Math.max(0, (top + height - clientY) / height));
  const value = minimum + fraction * (maximum - minimum);
  return Math.min(maximum, Math.max(minimum, Math.round(value / step) * step));
}

export function maximumNonCoveringCutScale(options: {
  center: ScalePoint;
  pivot: ScalePoint;
  width: number;
  height: number;
  pattern: "door" | "window-four-pane" | "arch";
  container: ScaleBounds;
  maximum: number;
}): number {
  if (options.pattern === "window-four-pane" || options.maximum <= 1) return options.maximum;
  if (!cutCoversRectangle(options, options.maximum)) return options.maximum;
  if (cutCoversRectangle(options, 1)) return 1;
  let lower = 1;
  let upper = options.maximum;
  for (let iteration = 0; iteration < 48; iteration += 1) {
    const factor = (lower + upper) / 2;
    if (cutCoversRectangle(options, factor)) upper = factor;
    else lower = factor;
  }
  return Math.max(1, lower * 0.999);
}

function cutCoversRectangle(
  options: Parameters<typeof maximumNonCoveringCutScale>[0],
  factor: number
): boolean {
  const center = scalePoint(options.center, options.pivot, factor);
  const width = options.width * factor;
  const height = options.height * factor;
  const corners = [
    { y: options.container.min.y, z: options.container.min.z },
    { y: options.container.min.y, z: options.container.max.z },
    { y: options.container.max.y, z: options.container.min.z },
    { y: options.container.max.y, z: options.container.max.z }
  ];
  return corners.every((corner) => pointInsideCut(
    corner.y - center.y,
    corner.z - center.z,
    width,
    height,
    options.pattern
  ));
}

function pointInsideCut(
  y: number,
  z: number,
  width: number,
  height: number,
  pattern: "door" | "window-four-pane" | "arch"
): boolean {
  const halfWidth = width / 2;
  const halfHeight = height / 2;
  if (Math.abs(y) > halfWidth || z < -halfHeight) return false;
  if (pattern === "door") return z <= halfHeight;
  if (pattern === "window-four-pane") return false;
  const rise = Math.max(0, Math.min(halfWidth, halfHeight));
  if (rise <= 0) return false;
  const spring = halfHeight - rise;
  if (z <= spring) return true;
  const radius = (halfWidth * halfWidth + rise * rise) / (2 * rise);
  const centerZ = spring + rise - radius;
  const vertical = z - centerZ;
  return vertical >= 0 && y * y + vertical * vertical <= radius * radius;
}

function pivotCoordinate(bounds: ScaleBounds, anchor: ScaleAnchor, axis: AxisName): number {
  if (anchor[axis] < 0) return bounds.min[axis];
  if (anchor[axis] > 0) return bounds.max[axis];
  return (bounds.min[axis] + bounds.max[axis]) / 2;
}
