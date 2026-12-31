/** 2D polygon helpers over polygon-clipping (outer ring first, then holes). */
import polygonClipping from "polygon-clipping";
import { TOLERANCE } from "./input.ts";

export type Ring = [number, number][];
export type Polygon = Ring[];
export type MultiPolygon = Polygon[];

function ringPerimeter(ring: Ring): number {
  let total = 0;
  for (let index = 0; index + 1 < ring.length; index += 1) {
    total += Math.hypot(ring[index + 1]![0] - ring[index]![0], ring[index + 1]![1] - ring[index]![1]);
  }
  return total;
}

/** A ring thinner than the model tolerance (2·area / perimeter, about its width) is noise. */
function isSliver(ring: Ring): boolean {
  const perimeter = ringPerimeter(ring);
  return perimeter === 0 || (2 * Math.abs(ringSignedArea(ring))) / perimeter < TOLERANCE;
}

/** Drops sliver polygons and sliver holes. */
function clean(result: MultiPolygon): MultiPolygon {
  return result
    .filter((polygon) => polygon.length > 0 && !isSliver(polygon[0]!))
    .map((polygon) => [polygon[0]!, ...polygon.slice(1).filter((hole) => !isSliver(hole))]);
}

export function union(...parts: MultiPolygon[]): MultiPolygon {
  const nonEmpty = parts.filter((part) => part.length > 0);
  if (nonEmpty.length === 0) return [];
  return clean(polygonClipping.union(nonEmpty[0]!, ...nonEmpty.slice(1)) as MultiPolygon);
}

export function difference(a: MultiPolygon, b: MultiPolygon): MultiPolygon {
  if (a.length === 0) return [];
  if (b.length === 0) return a;
  return clean(polygonClipping.difference(a, b) as MultiPolygon);
}

export function intersection(a: MultiPolygon, b: MultiPolygon): MultiPolygon {
  if (a.length === 0 || b.length === 0) return [];
  return clean(polygonClipping.intersection(a, b) as MultiPolygon);
}

export function rectangle(u0: number, v0: number, u1: number, v1: number): Polygon {
  return [[[u0, v0], [u1, v0], [u1, v1], [u0, v1], [u0, v0]]];
}

/** Union of axis-aligned rectangles `[u0, v0, u1, v1]`. */
export function unionRectangles(rects: [number, number, number, number][]): MultiPolygon {
  return union(...rects.map(([u0, v0, u1, v1]) => [rectangle(u0, v0, u1, v1)]));
}

function ringSignedArea(ring: Ring): number {
  let total = 0;
  for (let index = 0; index + 1 < ring.length; index += 1) {
    const [x0, y0] = ring[index]!;
    const [x1, y1] = ring[index + 1]!;
    total += x0 * y1 - x1 * y0;
  }
  return total / 2;
}

export function area(p: MultiPolygon): number {
  let total = 0;
  for (const polygon of p) polygon.forEach((ring, index) => { total += (index === 0 ? 1 : -1) * Math.abs(ringSignedArea(ring)); });
  return total;
}

export function centroid(p: MultiPolygon): [number, number] {
  let total = 0;
  let cx = 0;
  let cy = 0;
  for (const polygon of p) polygon.forEach((ring, index) => {
    const signed = ringSignedArea(ring);
    const sign = (index === 0 ? 1 : -1) * Math.sign(signed);
    let rx = 0;
    let ry = 0;
    for (let i = 0; i + 1 < ring.length; i += 1) {
      const [x0, y0] = ring[i]!;
      const [x1, y1] = ring[i + 1]!;
      const cross = x0 * y1 - x1 * y0;
      rx += (x0 + x1) * cross;
      ry += (y0 + y1) * cross;
    }
    total += sign * signed;
    cx += (sign * rx) / 6;
    cy += (sign * ry) / 6;
  });
  return total === 0 ? [0, 0] : [cx / total, cy / total];
}

export function bounds(p: MultiPolygon): [number, number, number, number] {
  let [u0, v0, u1, v1] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const polygon of p) for (const [u, v] of polygon[0] ?? []) {
    u0 = Math.min(u0, u); v0 = Math.min(v0, v); u1 = Math.max(u1, u); v1 = Math.max(v1, v);
  }
  return [u0, v0, u1, v1];
}
