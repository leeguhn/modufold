/** Triangulated display meshes for polygons (earcut, holes supported). */
import earcut from "earcut";
import type { EngineMesh } from "../editor/protocol.ts";
import { transformPoint, type Mat4, type Vec3 } from "./math.ts";
import type { Polygon } from "./polygon.ts";

export function meshFromPolygon(id: string, polygon: Polygon, embed: (u: number, v: number) => Vec3, transform?: Mat4): EngineMesh {
  const flat: number[] = [];
  const holes: number[] = [];
  polygon.forEach((ring, index) => {
    const open = ring.length > 1 && ring[0]![0] === ring[ring.length - 1]![0] && ring[0]![1] === ring[ring.length - 1]![1] ? ring.slice(0, -1) : ring;
    if (index > 0) holes.push(flat.length / 2);
    for (const [u, v] of open) flat.push(u, v);
  });
  const positions: number[] = [];
  for (let index = 0; index < flat.length; index += 2) {
    const point = embed(flat[index]!, flat[index + 1]!);
    positions.push(...(transform ? transformPoint(transform, point) : point));
  }
  return { id, positions, indices: earcut(flat, holes, 2) };
}
