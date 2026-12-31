/** Small exact-enough linear algebra for rigid panel transforms. */

export type Vec3 = [number, number, number];

/** Row-major 4x4 matrix. */
export type Mat4 = Float64Array;

export function identity(): Mat4 {
  const m = new Float64Array(16);
  m[0] = m[5] = m[10] = m[15] = 1;
  return m;
}

/** Returns a·b, so the result applies b first. */
export function multiply(a: Mat4, b: Mat4): Mat4 {
  const out = new Float64Array(16);
  for (let row = 0; row < 4; row += 1) {
    for (let col = 0; col < 4; col += 1) {
      let sum = 0;
      for (let k = 0; k < 4; k += 1) sum += a[row * 4 + k]! * b[k * 4 + col]!;
      out[row * 4 + col] = sum;
    }
  }
  return out;
}

/** Right-handed rotation about the line through `point` along `direction`. */
export function rotationAboutLine(angleRadians: number, direction: Vec3, point: Vec3): Mat4 {
  const length = Math.hypot(direction[0], direction[1], direction[2]);
  if (length === 0) throw new Error("Rotation axis has zero length.");
  const [x, y, z] = [direction[0] / length, direction[1] / length, direction[2] / length];
  const c = Math.cos(angleRadians);
  const s = Math.sin(angleRadians);
  const t = 1 - c;
  const r = [
    t * x * x + c, t * x * y - s * z, t * x * z + s * y,
    t * x * y + s * z, t * y * y + c, t * y * z - s * x,
    t * x * z - s * y, t * y * z + s * x, t * z * z + c
  ];
  const m = identity();
  for (let row = 0; row < 3; row += 1) {
    for (let col = 0; col < 3; col += 1) m[row * 4 + col] = r[row * 3 + col]!;
    m[row * 4 + 3] = point[row]! - (r[row * 3]! * point[0] + r[row * 3 + 1]! * point[1] + r[row * 3 + 2]! * point[2]);
  }
  return m;
}

export function transformPoint(m: Mat4, p: Vec3): Vec3 {
  return [
    m[0]! * p[0] + m[1]! * p[1] + m[2]! * p[2] + m[3]!,
    m[4]! * p[0] + m[5]! * p[1] + m[6]! * p[2] + m[7]!,
    m[8]! * p[0] + m[9]! * p[1] + m[10]! * p[2] + m[11]!
  ];
}

export function transformDirection(m: Mat4, v: Vec3): Vec3 {
  return [
    m[0]! * v[0] + m[1]! * v[1] + m[2]! * v[2],
    m[4]! * v[0] + m[5]! * v[1] + m[6]! * v[2],
    m[8]! * v[0] + m[9]! * v[1] + m[10]! * v[2]
  ];
}
