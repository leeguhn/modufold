import type { EngineMesh } from "./protocol.ts";

export type ScalarInterval = readonly [number, number];

export function visibleSpineIntervals(
  panelMeshes: EngineMesh[],
  spineX: number,
  firstY: number,
  secondY: number,
  tolerance = 1e-7
): ScalarInterval[] {
  const lineMin = Math.min(firstY, secondY);
  const lineMax = Math.max(firstY, secondY);
  const covered = mergeIntervals(
    panelMeshes.flatMap((mesh) => meshIntervalsAtX(mesh, spineX, tolerance)),
    tolerance
  );
  const visible: ScalarInterval[] = [];
  let cursor = lineMin;
  for (const [coveredMin, coveredMax] of covered) {
    const clippedMin = Math.max(lineMin, coveredMin);
    const clippedMax = Math.min(lineMax, coveredMax);
    if (clippedMax <= lineMin + tolerance || clippedMin >= lineMax - tolerance) continue;
    if (clippedMin > cursor + tolerance) visible.push([cursor, clippedMin]);
    cursor = Math.max(cursor, clippedMax);
    if (cursor >= lineMax - tolerance) break;
  }
  if (cursor < lineMax - tolerance) visible.push([cursor, lineMax]);
  return visible;
}

function meshIntervalsAtX(
  mesh: EngineMesh,
  targetX: number,
  tolerance: number
): ScalarInterval[] {
  const intervals: ScalarInterval[] = [];
  for (let offset = 0; offset + 2 < mesh.indices.length; offset += 3) {
    const triangle = [
      meshPoint(mesh, mesh.indices[offset]),
      meshPoint(mesh, mesh.indices[offset + 1]),
      meshPoint(mesh, mesh.indices[offset + 2])
    ];
    if (triangle.some((point) => point === null)) continue;
    const points = triangle as [[number, number], [number, number], [number, number]];
    const intersections: number[] = [];
    for (const [first, second] of [[points[0], points[1]], [points[1], points[2]], [points[2], points[0]]]) {
      const deltaX = second[0] - first[0];
      if (Math.abs(deltaX) <= tolerance) {
        if (Math.abs(first[0] - targetX) <= tolerance) intersections.push(first[1], second[1]);
        continue;
      }
      const amount = (targetX - first[0]) / deltaX;
      if (amount < -tolerance || amount > 1 + tolerance) continue;
      intersections.push(first[1] + (second[1] - first[1]) * amount);
    }
    if (intersections.length < 2) continue;
    const minimum = Math.min(...intersections);
    const maximum = Math.max(...intersections);
    if (maximum > minimum + tolerance) intervals.push([minimum, maximum]);
  }
  return intervals;
}

function mergeIntervals(intervals: ScalarInterval[], tolerance: number): ScalarInterval[] {
  const ordered = intervals
    .map(([first, second]) => [Math.min(first, second), Math.max(first, second)] as ScalarInterval)
    .sort((first, second) => first[0] - second[0]);
  const merged: Array<[number, number]> = [];
  for (const [minimum, maximum] of ordered) {
    const previous = merged.at(-1);
    if (!previous || minimum > previous[1] + tolerance) {
      merged.push([minimum, maximum]);
      continue;
    }
    previous[1] = Math.max(previous[1], maximum);
  }
  return merged;
}

function meshPoint(mesh: EngineMesh, index: number | undefined): [number, number] | null {
  if (index === undefined || index < 0) return null;
  const offset = index * 3;
  const x = mesh.positions[offset];
  const y = mesh.positions[offset + 1];
  if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
  return [x!, y!];
}
