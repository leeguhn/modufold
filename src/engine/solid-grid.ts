/** An exact axis-aligned solid: occupancy cells on the scene's distinct coordinates. */
import { EngineError, type FittedBox } from "./input.ts";

/** Largest grid the browser engine builds; beyond it a scene takes seconds. */
export const MAX_GRID_CELLS = 4_000_000;

function gridLines(values: number[], tolerance: number, includeZero: boolean): number[] {
  const snapped = values.map((value) => (includeZero && Math.abs(value) <= tolerance ? 0 : value));
  if (includeZero) snapped.push(0);
  snapped.sort((a, b) => a - b);
  const lines: number[] = [];
  let clusterStart = Number.NEGATIVE_INFINITY;
  for (const value of snapped) {
    if (value - clusterStart <= tolerance) {
      if (value === 0) lines[lines.length - 1] = 0;
      continue;
    }
    lines.push(value);
    clusterStart = value;
  }
  return lines;
}

function nearestIndex(lines: number[], value: number): number {
  let low = 0;
  let high = lines.length - 1;
  while (high - low > 1) {
    const mid = (low + high) >> 1;
    if (lines[mid]! <= value) low = mid;
    else high = mid;
  }
  return Math.abs(lines[low]! - value) <= Math.abs(lines[high]! - value) ? low : high;
}

export class SolidGrid {
  readonly xs: number[];
  readonly ys: number[];
  readonly zs: number[];
  readonly nx: number;
  readonly ny: number;
  readonly nz: number;
  private readonly cells: Uint8Array;

  constructor(xs: number[], ys: number[], zs: number[], cells?: Uint8Array) {
    this.xs = xs;
    this.ys = ys;
    this.zs = zs;
    this.nx = Math.max(0, xs.length - 1);
    this.ny = Math.max(0, ys.length - 1);
    this.nz = Math.max(0, zs.length - 1);
    this.cells = cells ?? new Uint8Array(this.nx * this.ny * this.nz);
  }

  static fromBoxes(boxes: FittedBox[], tolerance: number): SolidGrid {
    const xs = gridLines(boxes.flatMap((box) => [box.min[0], box.max[0]]), tolerance, true);
    const ys = gridLines(boxes.flatMap((box) => [box.min[1], box.max[1]]), tolerance, false);
    const zs = gridLines(boxes.flatMap((box) => [box.min[2], box.max[2]]), tolerance, true);
    const cells = Math.max(0, xs.length - 1) * Math.max(0, ys.length - 1) * Math.max(0, zs.length - 1);
    if (cells > MAX_GRID_CELLS) {
      throw new EngineError(`This scene is too complex for the browser engine (${cells.toLocaleString("en-US")} grid cells; the limit is ${MAX_GRID_CELLS.toLocaleString("en-US")}). Remove or merge some modules.`);
    }
    const grid = new SolidGrid(xs, ys, zs);
    if (ys.length < 2) return grid;
    for (const box of boxes) {
      const [i0, i1] = [nearestIndex(xs, box.min[0]), nearestIndex(xs, box.max[0])];
      const [j0, j1] = [nearestIndex(ys, box.min[1]), nearestIndex(ys, box.max[1])];
      const [k0, k1] = [nearestIndex(zs, box.min[2]), nearestIndex(zs, box.max[2])];
      for (let i = i0; i < i1; i += 1) for (let j = j0; j < j1; j += 1) for (let k = k0; k < k1; k += 1) grid.set(i, j, k, true);
    }
    return grid;
  }

  index(i: number, j: number, k: number): number {
    return (i * this.ny + j) * this.nz + k;
  }

  /** False outside the grid. */
  occupied(i: number, j: number, k: number): boolean {
    if (i < 0 || j < 0 || k < 0 || i >= this.nx || j >= this.ny || k >= this.nz) return false;
    return this.cells[this.index(i, j, k)] === 1;
  }

  set(i: number, j: number, k: number, value: boolean): void {
    this.cells[this.index(i, j, k)] = value ? 1 : 0;
  }

  clone(): SolidGrid {
    return new SolidGrid(this.xs, this.ys, this.zs, this.cells.slice());
  }

  cellVolume(i: number, j: number, k: number): number {
    return (this.xs[i + 1]! - this.xs[i]!) * (this.ys[j + 1]! - this.ys[j]!) * (this.zs[k + 1]! - this.zs[k]!);
  }

  volume(): number {
    let total = 0;
    for (let i = 0; i < this.nx; i += 1) for (let j = 0; j < this.ny; j += 1) for (let k = 0; k < this.nz; k += 1) {
      if (this.occupied(i, j, k)) total += this.cellVolume(i, j, k);
    }
    return total;
  }

  /** Component index per cell (-1 when empty); cells join only through shared faces. */
  components(): Int32Array {
    const labels = new Int32Array(this.cells.length).fill(-1);
    let next = 0;
    const stack: number[] = [];
    for (let i = 0; i < this.nx; i += 1) for (let j = 0; j < this.ny; j += 1) for (let k = 0; k < this.nz; k += 1) {
      const start = this.index(i, j, k);
      if (!this.cells[start] || labels[start] !== -1) continue;
      labels[start] = next;
      stack.push(i, j, k);
      while (stack.length > 0) {
        const ck = stack.pop()!, cj = stack.pop()!, ci = stack.pop()!;
        for (const [di, dj, dk] of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]] as const) {
          const [ni, nj, nk] = [ci + di, cj + dj, ck + dk];
          if (!this.occupied(ni, nj, nk)) continue;
          const neighbor = this.index(ni, nj, nk);
          if (labels[neighbor] !== -1) continue;
          labels[neighbor] = next;
          stack.push(ni, nj, nk);
        }
      }
      next += 1;
    }
    return labels;
  }

  componentCount(): number {
    let count = 0;
    for (const label of this.components()) count = Math.max(count, label + 1);
    return count;
  }
}
