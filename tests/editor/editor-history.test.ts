import assert from "node:assert/strict";
import test from "node:test";
import { createEditorHistory } from "../../src/editor/editor-history.ts";

test("history traverses committed states and invalidates redo after a new edit", () => {
  const history = createEditorHistory<{ value: number }>();
  history.reset({ value: 1 });
  history.commit({ value: 2 });
  history.commit({ value: 3 });
  assert.deepEqual(history.undo(), { value: 2 });
  assert.deepEqual(history.redo(), { value: 3 });
  assert.deepEqual(history.undo(), { value: 2 });
  history.commit({ value: 4 });
  assert.equal(history.canRedo(), false);
  assert.deepEqual(history.undo(), { value: 2 });
  assert.deepEqual(history.undo(), { value: 1 });
});

test("history ignores equivalent snapshots", () => {
  const history = createEditorHistory<{ value: number }>();
  history.reset({ value: 1 });
  assert.equal(history.commit({ value: 1 }), false);
  assert.equal(history.canUndo(), false);
});
