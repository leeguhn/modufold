/** The two directional passes (`run_projection_stage` with the input carried into the union). */
import { SolidGrid } from "./solid-grid.ts";

/** Fills every row along `axis` from the base plane to its farthest occupied cell. */
export function projectAlong(grid: SolidGrid, axis: "x" | "z"): SolidGrid {
  const result = grid.clone();
  if (axis === "x") {
    for (let j = 0; j < grid.ny; j += 1) for (let k = 0; k < grid.nz; k += 1) {
      let far = -1;
      for (let i = 0; i < grid.nx; i += 1) if (grid.occupied(i, j, k)) far = i;
      for (let i = 0; i <= far; i += 1) result.set(i, j, k, true);
    }
  } else {
    for (let i = 0; i < grid.nx; i += 1) for (let j = 0; j < grid.ny; j += 1) {
      let far = -1;
      for (let k = 0; k < grid.nz; k += 1) if (grid.occupied(i, j, k)) far = k;
      for (let k = 0; k <= far; k += 1) result.set(i, j, k, true);
    }
  }
  return result;
}

export function runProjectionPasses(grid: SolidGrid, order: "XZ" | "ZX"): SolidGrid {
  return order === "XZ" ? projectAlong(projectAlong(grid, "x"), "z") : projectAlong(projectAlong(grid, "z"), "x");
}

/** True when another pass along `axis` adds no volume (`validate_axis_fixed_point`). */
export function isStableAlong(grid: SolidGrid, axis: "x" | "z"): boolean {
  const projected = projectAlong(grid, axis);
  for (let i = 0; i < grid.nx; i += 1) for (let j = 0; j < grid.ny; j += 1) for (let k = 0; k < grid.nz; k += 1) {
    if (projected.occupied(i, j, k) !== grid.occupied(i, j, k)) return false;
  }
  return true;
}
