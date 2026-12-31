export interface ArchProfilePoint {
  y: number;
  z: number;
}

/**
 * Produces a balanced default arch. It is semicircular whenever the opening
 * has enough height, and becomes a shallower circular segment when squat.
 */
export function standardArchRise(width: number, height: number): number {
  return Math.max(0, Math.min(width / 2, height / 2));
}

export function layoutArchCurve(
  width: number,
  height: number,
  segments = 24
): ArchProfilePoint[] {
  const halfWidth = width / 2;
  const rise = standardArchRise(width, height);
  const springZ = height / 2 - rise;
  if (halfWidth <= 0 || rise <= 0) return [];

  const radius = (halfWidth * halfWidth + rise * rise) / (2 * rise);
  const centerZ = springZ + rise - radius;
  const endpointAngle = Math.atan2(springZ - centerZ, halfWidth);
  const count = Math.max(4, Math.round(segments));
  return Array.from({ length: count + 1 }, (_, index) => {
    const angle = Math.PI - endpointAngle + (endpointAngle * 2 - Math.PI) * (index / count);
    return {
      y: Math.cos(angle) * radius,
      z: centerZ + Math.sin(angle) * radius
    };
  });
}

export function layoutArchOutline(
  width: number,
  height: number,
  segments = 24
): ArchProfilePoint[] {
  const curve = layoutArchCurve(width, height, segments);
  if (curve.length === 0) return [];
  return [
    { y: -width / 2, z: -height / 2 },
    ...curve,
    { y: width / 2, z: -height / 2 }
  ];
}
