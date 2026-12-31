import assert from "node:assert/strict";
import test from "node:test";
import type { EngineMesh } from "../../src/editor/protocol.ts";
import { visibleSpineIntervals } from "../../src/editor/template-spine.ts";

function rectangle(id: string, minX: number, minY: number, maxX: number, maxY: number): EngineMesh {
  return {
    id,
    positions: [
      minX, minY, 0,
      maxX, minY, 0,
      maxX, maxY, 0,
      minX, maxY, 0
    ],
    indices: [0, 1, 2, 0, 2, 3]
  };
}

test("removes the parent fold beneath a panel crossing the spine", () => {
  assert.deepEqual(
    visibleSpineIntervals([rectangle("panel", -10, 20, 10, 60)], 0, 0, 100),
    [[0, 20], [60, 100]]
  );
});

test("merges overlapping module coverage before splitting the parent fold", () => {
  assert.deepEqual(
    visibleSpineIntervals([
      rectangle("first", -10, 15, 10, 45),
      rectangle("second", -5, 35, 5, 70)
    ], 0, 0, 100),
    [[0, 15], [70, 100]]
  );
});

test("preserves the complete parent fold when panels do not cross it", () => {
  assert.deepEqual(
    visibleSpineIntervals([rectangle("panel", 10, 20, 30, 60)], 0, 0, 100),
    [[0, 100]]
  );
});
