export interface Bounds3 {
  min: { x: number; y: number; z: number };
  max: { x: number; y: number; z: number };
}

export interface Position3 {
  x: number;
  y: number;
  z: number;
}

export interface Size3 extends Position3 {}

export interface Quaternion4 extends Position3 {
  w: number;
}

export interface OrientedBoxState {
  position: Position3;
  size: Size3;
}

export function constrainPositionToBounds(
  position: Position3,
  objectBounds: Bounds3,
  containerBounds: Bounds3
): { position: Position3; constrainedAxes: Array<"x" | "y" | "z"> } {
  const next = { ...position };
  const constrainedAxes: Array<"x" | "y" | "z"> = [];

  for (const axis of ["x", "y", "z"] as const) {
    const objectSize = objectBounds.max[axis] - objectBounds.min[axis];
    const containerSize = containerBounds.max[axis] - containerBounds.min[axis];
    let correction = 0;

    if (objectSize > containerSize) {
      const objectCenter = (objectBounds.min[axis] + objectBounds.max[axis]) / 2;
      const containerCenter = (containerBounds.min[axis] + containerBounds.max[axis]) / 2;
      correction = containerCenter - objectCenter;
    } else if (objectBounds.min[axis] < containerBounds.min[axis]) {
      correction = containerBounds.min[axis] - objectBounds.min[axis];
    } else if (objectBounds.max[axis] > containerBounds.max[axis]) {
      correction = containerBounds.max[axis] - objectBounds.max[axis];
    }

    if (correction !== 0) {
      next[axis] += correction;
      constrainedAxes.push(axis);
    }
  }

  return { position: next, constrainedAxes };
}

export function constrainResizeToBounds(
  initial: OrientedBoxState,
  proposed: OrientedBoxState,
  quaternion: Quaternion4,
  containerBounds: Bounds3
): { state: OrientedBoxState; constrained: boolean } {
  if (isOrientedBoxInside(proposed, quaternion, containerBounds)) {
    return { state: proposed, constrained: false };
  }
  if (!isOrientedBoxInside(initial, quaternion, containerBounds)) {
    return { state: initial, constrained: true };
  }

  let lower = 0;
  let upper = 1;
  for (let iteration = 0; iteration < 52; iteration += 1) {
    const amount = (lower + upper) / 2;
    const candidate = interpolateBoxState(initial, proposed, amount);
    if (isOrientedBoxInside(candidate, quaternion, containerBounds)) lower = amount;
    else upper = amount;
  }
  return {
    state: interpolateBoxState(initial, proposed, lower),
    constrained: true
  };
}

export function orientedBoxBounds(state: OrientedBoxState, quaternion: Quaternion4): Bounds3 {
  const { x, y, z, w } = quaternion;
  const matrix = [
    [1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)],
    [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)],
    [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]
  ];
  const half = [state.size.x / 2, state.size.y / 2, state.size.z / 2];
  const extent = matrix.map((row) =>
    Math.abs(row[0]!) * half[0]! + Math.abs(row[1]!) * half[1]! + Math.abs(row[2]!) * half[2]!
  );
  return {
    min: {
      x: state.position.x - extent[0]!,
      y: state.position.y - extent[1]!,
      z: state.position.z - extent[2]!
    },
    max: {
      x: state.position.x + extent[0]!,
      y: state.position.y + extent[1]!,
      z: state.position.z + extent[2]!
    }
  };
}

function interpolateBoxState(
  initial: OrientedBoxState,
  proposed: OrientedBoxState,
  amount: number
): OrientedBoxState {
  const interpolate = (from: number, to: number) => from + (to - from) * amount;
  return {
    position: {
      x: interpolate(initial.position.x, proposed.position.x),
      y: interpolate(initial.position.y, proposed.position.y),
      z: interpolate(initial.position.z, proposed.position.z)
    },
    size: {
      x: interpolate(initial.size.x, proposed.size.x),
      y: interpolate(initial.size.y, proposed.size.y),
      z: interpolate(initial.size.z, proposed.size.z)
    }
  };
}

function isOrientedBoxInside(
  state: OrientedBoxState,
  quaternion: Quaternion4,
  containerBounds: Bounds3
): boolean {
  const bounds = orientedBoxBounds(state, quaternion);
  const tolerance = 1e-9;
  return (["x", "y", "z"] as const).every((axis) =>
    bounds.min[axis] >= containerBounds.min[axis] - tolerance &&
    bounds.max[axis] <= containerBounds.max[axis] + tolerance
  );
}
