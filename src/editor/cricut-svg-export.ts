import type { EngineMesh, TemplateGeometry, Vector3Tuple } from "./protocol.ts";
import { visibleSpineIntervals } from "./template-spine.ts";

export type Point2 = readonly [number, number];
export type Segment2 = readonly [Point2, Point2];

const A4_WIDTH_MM = 210;
const A4_HEIGHT_MM = 297;
const GEOMETRY_TOLERANCE = 1e-4;

/** Length of each cut and of each uncut bridge along a perforated fold, in millimeters. */
export interface PerforationPattern {
  cut: number;
  gap: number;
}

/** Mountain folds are perforated as dashes and valley folds as dots, so both stay distinguishable on the cut sheet. */
export const MOUNTAIN_PERFORATION: PerforationPattern = { cut: 2, gap: 1 };
export const VALLEY_PERFORATION: PerforationPattern = { cut: 0.8, gap: 1 };

export interface CricutSvgOptions {
  /**
   * `score`: fold lines are separate layers for the scoring stylus.
   * `perforate`: fold lines are written as short, separate cut segments, so
   * the blade cuts and perforates the whole sheet in one operation.
   */
  foldLines?: "score" | "perforate";
}

/**
 * Builds a Cricut-safe, portrait A4 SVG from the engine's flattened
 * template. Design Space imports every vector as Basic Cut, so distinct flat
 * colors and groups make the score layers easy to select and reassign.
 */
export function buildCricutSvg(template: TemplateGeometry, options: CricutSvgOptions = {}): string {
  assertA4Bounds(template.paperBounds);

  const paperOpeningSegments = template.paperMeshes
    .flatMap(meshBoundarySegments)
    .filter(([first, second]) => !isPaperPerimeterSegment(first, second, template.paperBounds));
  const panelBoundarySegments = template.panelMeshes.flatMap(meshBoundarySegments);
  const hingeSegments = template.hinges.map(({ points }) => toSegment2(points));
  const [spineStart, spineEnd] = template.spine.points;
  const spineSegments: Segment2[] = visibleSpineIntervals(
    template.panelMeshes,
    template.spineX,
    spineStart[1],
    spineEnd[1]
  ).map(([firstY, secondY]) => [
    [template.spineX, firstY],
    [template.spineX, secondY]
  ]);
  const scoreSegments = [...hingeSegments, ...spineSegments];
  const cutSegments = normalizeSegments(
    [...paperOpeningSegments, ...panelBoundarySegments]
      .map(toSegment2)
      .flatMap((segment) => subtractSegments(segment, scoreSegments))
  );
  const mountainSegments = normalizeSegments(
    template.hinges
      .filter((hinge) => hinge.foldSign === "INWARD")
      .map(({ points }) => toSegment2(points))
  );
  const valleySegments = normalizeSegments(
    template.hinges
      .filter((hinge) => hinge.foldSign !== "INWARD")
      .map(({ points }) => toSegment2(points))
  );

  const layer = (id: string, color: string, segments: readonly Segment2[]): string => {
    const path = pathData(segments, template.paperBounds);
    return path
      ? `  <g id="${id}" fill="none" stroke="${color}" stroke-width="0.1"><path d="${path}" /></g>`
      : "";
  };
  const guide = "  <g id=\"A4_GUIDE\" fill=\"none\" stroke=\"#00a651\" stroke-width=\"0.1\"><path d=\"M 0 0 H 210 V 297 H 0 Z\" /></g>";
  const spine = normalizeSegments(spineSegments);
  const perforate = options.foldLines === "perforate";
  const layers = (perforate
    ? [
        guide,
        layer("CUT", "#000000", cutSegments),
        layer("PERFORATE_MOUNTAIN", "#000000", perforateSegments(mountainSegments, MOUNTAIN_PERFORATION)),
        layer("PERFORATE_VALLEY", "#000000", perforateSegments(valleySegments, VALLEY_PERFORATION)),
        layer(
          "PERFORATE_SPINE",
          "#000000",
          perforateSegments(
            spine,
            template.spine.foldSign === "INWARD" ? MOUNTAIN_PERFORATION : VALLEY_PERFORATION
          )
        )
      ]
    : [
        guide,
        layer("CUT", "#000000", cutSegments),
        layer("SCORE_MOUNTAIN", "#d32f2f", mountainSegments),
        layer("SCORE_VALLEY", "#1976d2", valleySegments),
        layer("SCORE_SPINE", "#7b1fa2", spine)
      ]
  ).filter(Boolean).join("\n");
  const instructions = perforate
    ? "In Cricut Design Space: hide A4_GUIDE (or cut it from larger stock), keep every other layer Basic Cut, then Attach all layers. Mountain folds are dashes; valley folds are dots."
    : "In Cricut Design Space: A4_GUIDE = Guide, CUT = Basic Cut, SCORE_* = Score, then Attach all layers.";

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${A4_WIDTH_MM}mm" height="${A4_HEIGHT_MM}mm" viewBox="0 0 ${A4_WIDTH_MM} ${A4_HEIGHT_MM}">
  <!-- ${instructions} -->
${layers}
</svg>
`;
}

/**
 * Splits each fold line into cut segments separated by uncut bridges. The
 * pattern is centered on the line so both ends stay uncut, which keeps panel
 * corners attached. A line too short for one cut between two half-gaps stays
 * uncut.
 */
export function perforateSegments(
  segments: readonly Segment2[],
  pattern: PerforationPattern
): Segment2[] {
  return segments.flatMap(([first, second]) => {
    const length = Math.sqrt(distanceSquared(first, second));
    const period = pattern.cut + pattern.gap;
    const count = Math.floor((length - pattern.gap) / period);
    if (count < 1) return [];
    const used = count * pattern.cut + (count - 1) * pattern.gap;
    const start = (length - used) / 2;
    return Array.from({ length: count }, (_, index): Segment2 => {
      const from = start + index * period;
      return [
        interpolate(first, second, from / length),
        interpolate(first, second, (from + pattern.cut) / length)
      ];
    });
  });
}

function pathData(
  segments: readonly Segment2[],
  bounds: TemplateGeometry["paperBounds"]
): string {
  return segments.map(([first, second]) => {
    const [firstX, firstY] = portraitPoint(first, bounds);
    const [secondX, secondY] = portraitPoint(second, bounds);
    return `M ${formatNumber(firstX)} ${formatNumber(firstY)} L ${formatNumber(secondX)} ${formatNumber(secondY)}`;
  }).join(" ");
}

function portraitPoint(
  [x, y]: Point2,
  bounds: TemplateGeometry["paperBounds"]
): Point2 {
  return [y - bounds.minY, x - bounds.minX];
}

function subtractSegments(segment: Segment2, blockers: readonly Segment2[]): Segment2[] {
  return blockers.reduce<Segment2[]>(
    (fragments, blocker) => fragments.flatMap((fragment) => subtractCollinearOverlap(fragment, blocker)),
    [segment]
  );
}

function subtractCollinearOverlap(segment: Segment2, blocker: Segment2): Segment2[] {
  const [first, second] = segment;
  const direction: Point2 = [second[0] - first[0], second[1] - first[1]];
  const lengthSquared = dot(direction, direction);
  if (lengthSquared <= GEOMETRY_TOLERANCE ** 2) return [];

  const blockerFirst: Point2 = [blocker[0][0] - first[0], blocker[0][1] - first[1]];
  const blockerSecond: Point2 = [blocker[1][0] - first[0], blocker[1][1] - first[1]];
  const length = Math.sqrt(lengthSquared);
  if (
    Math.abs(cross(direction, blockerFirst)) / length > GEOMETRY_TOLERANCE ||
    Math.abs(cross(direction, blockerSecond)) / length > GEOMETRY_TOLERANCE
  ) {
    return [segment];
  }

  const firstAmount = dot(blockerFirst, direction) / lengthSquared;
  const secondAmount = dot(blockerSecond, direction) / lengthSquared;
  const overlapStart = Math.max(0, Math.min(firstAmount, secondAmount));
  const overlapEnd = Math.min(1, Math.max(firstAmount, secondAmount));
  const amountTolerance = GEOMETRY_TOLERANCE / length;
  if (overlapEnd <= overlapStart + amountTolerance) return [segment];

  const fragments: Segment2[] = [];
  if (overlapStart > amountTolerance) {
    fragments.push([first, interpolate(first, second, overlapStart)]);
  }
  if (overlapEnd < 1 - amountTolerance) {
    fragments.push([interpolate(first, second, overlapEnd), second]);
  }
  return fragments;
}

function normalizeSegments(segments: readonly Segment2[]): Segment2[] {
  const seen = new Set<string>();
  const unique = segments.filter(([first, second]) => {
    if (distanceSquared(first, second) <= GEOMETRY_TOLERANCE ** 2) return false;
    const firstKey = pointKey(first);
    const secondKey = pointKey(second);
    const key = firstKey < secondKey ? `${firstKey}:${secondKey}` : `${secondKey}:${firstKey}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  const merged: Segment2[] = [];
  for (const segment of unique) {
    let candidate = segment;
    let changed = true;
    while (changed) {
      changed = false;
      for (let index = 0; index < merged.length; index += 1) {
        const union = mergeCollinearOverlap(candidate, merged[index]!);
        if (!union) continue;
        candidate = union;
        merged.splice(index, 1);
        changed = true;
        break;
      }
    }
    merged.push(candidate);
  }
  return merged;
}

function mergeCollinearOverlap(firstSegment: Segment2, secondSegment: Segment2): Segment2 | null {
  const [first, second] = firstSegment;
  const direction: Point2 = [second[0] - first[0], second[1] - first[1]];
  const lengthSquared = dot(direction, direction);
  if (lengthSquared <= GEOMETRY_TOLERANCE ** 2) return null;
  const length = Math.sqrt(lengthSquared);
  const secondFirst: Point2 = [secondSegment[0][0] - first[0], secondSegment[0][1] - first[1]];
  const secondSecond: Point2 = [secondSegment[1][0] - first[0], secondSegment[1][1] - first[1]];
  if (
    Math.abs(cross(direction, secondFirst)) / length > GEOMETRY_TOLERANCE ||
    Math.abs(cross(direction, secondSecond)) / length > GEOMETRY_TOLERANCE
  ) {
    return null;
  }
  const firstAmount = dot(secondFirst, direction) / lengthSquared;
  const secondAmount = dot(secondSecond, direction) / lengthSquared;
  const intervalMin = Math.min(firstAmount, secondAmount);
  const intervalMax = Math.max(firstAmount, secondAmount);
  const amountTolerance = GEOMETRY_TOLERANCE / length;
  if (intervalMax < -amountTolerance || intervalMin > 1 + amountTolerance) return null;
  const minimum = Math.min(0, intervalMin);
  const maximum = Math.max(1, intervalMax);
  return [interpolate(first, second, minimum), interpolate(first, second, maximum)];
}

function meshBoundarySegments(mesh: EngineMesh): Array<[Vector3Tuple, Vector3Tuple]> {
  const edgeCounts = new Map<string, { count: number; first: number; second: number }>();
  for (let index = 0; index < mesh.indices.length; index += 3) {
    const triangle = mesh.indices.slice(index, index + 3);
    for (const [first, second] of [
      [triangle[0]!, triangle[1]!],
      [triangle[1]!, triangle[2]!],
      [triangle[2]!, triangle[0]!]
    ]) {
      const low = Math.min(first, second);
      const high = Math.max(first, second);
      const key = `${low}:${high}`;
      const edge = edgeCounts.get(key);
      if (edge) edge.count += 1;
      else edgeCounts.set(key, { count: 1, first, second });
    }
  }
  return Array.from(edgeCounts.values())
    .filter((edge) => edge.count === 1)
    .map((edge) => [meshPoint(mesh, edge.first), meshPoint(mesh, edge.second)]);
}

function isPaperPerimeterSegment(
  first: Vector3Tuple,
  second: Vector3Tuple,
  bounds: TemplateGeometry["paperBounds"]
): boolean {
  return [bounds.minX, bounds.maxX].some((x) =>
    Math.abs(first[0] - x) <= GEOMETRY_TOLERANCE && Math.abs(second[0] - x) <= GEOMETRY_TOLERANCE
  ) || [bounds.minY, bounds.maxY].some((y) =>
    Math.abs(first[1] - y) <= GEOMETRY_TOLERANCE && Math.abs(second[1] - y) <= GEOMETRY_TOLERANCE
  );
}

function meshPoint(mesh: EngineMesh, index: number): Vector3Tuple {
  const offset = index * 3;
  return [
    mesh.positions[offset] ?? 0,
    mesh.positions[offset + 1] ?? 0,
    mesh.positions[offset + 2] ?? 0
  ];
}

function toSegment2([first, second]: readonly [Vector3Tuple, Vector3Tuple]): Segment2 {
  return [[first[0], first[1]], [second[0], second[1]]];
}

function assertA4Bounds(bounds: TemplateGeometry["paperBounds"]): void {
  const portraitWidth = bounds.maxY - bounds.minY;
  const portraitHeight = bounds.maxX - bounds.minX;
  if (
    Math.abs(portraitWidth - A4_WIDTH_MM) > GEOMETRY_TOLERANCE ||
    Math.abs(portraitHeight - A4_HEIGHT_MM) > GEOMETRY_TOLERANCE
  ) {
    throw new Error(`Cricut export requires an A4 template, received ${portraitWidth} × ${portraitHeight} mm.`);
  }
}

function interpolate(first: Point2, second: Point2, amount: number): Point2 {
  return [
    first[0] + (second[0] - first[0]) * amount,
    first[1] + (second[1] - first[1]) * amount
  ];
}

function pointKey([x, y]: Point2): string {
  return `${Math.round(x / GEOMETRY_TOLERANCE)},${Math.round(y / GEOMETRY_TOLERANCE)}`;
}

function formatNumber(value: number): string {
  const rounded = Math.abs(value) <= GEOMETRY_TOLERANCE ? 0 : Math.round(value * 10_000) / 10_000;
  return String(rounded);
}

function dot(first: Point2, second: Point2): number {
  return first[0] * second[0] + first[1] * second[1];
}

function cross(first: Point2, second: Point2): number {
  return first[0] * second[1] - first[1] * second[0];
}

function distanceSquared(first: Point2, second: Point2): number {
  const deltaX = second[0] - first[0];
  const deltaY = second[1] - first[1];
  return deltaX * deltaX + deltaY * deltaY;
}
