export type RectangleCutTarget = "auto" | "host-wall";

export function classifyRectangleCutTarget(
  cutX: number,
  wallX: number,
  tolerance = 1e-6
): RectangleCutTarget {
  return Math.abs(cutX - wallX) <= tolerance ? "host-wall" : "auto";
}
