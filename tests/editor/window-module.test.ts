import assert from "node:assert/strict";
import test from "node:test";

import {
  DEFAULT_WINDOW_PANEL_SPACING,
  layoutFourPaneWindowCuts,
  maximumWindowPanelSpacing
} from "../../src/editor/window-module.ts";

test("uses a five millimeter default with a practical slider maximum", () => {
  assert.equal(DEFAULT_WINDOW_PANEL_SPACING, 5);
  assert.equal(maximumWindowPanelSpacing(100, 80), 20);
  assert.equal(maximumWindowPanelSpacing(100, 8), 2);
});

test("lays out four equally sized panes around centered mullions", () => {
  const panes = layoutFourPaneWindowCuts(100, 80, 10);

  assert.equal(panes.length, 4);
  assert.deepEqual(new Set(panes.map((pane) => pane.width)), new Set([45]));
  assert.deepEqual(new Set(panes.map((pane) => pane.height)), new Set([35]));
  assert.deepEqual(panes.map((pane) => [pane.offsetY, pane.offsetZ]), [
    [-27.5, -22.5],
    [27.5, -22.5],
    [-27.5, 22.5],
    [27.5, 22.5]
  ]);
});

test("resizing the outer width changes every pane width equally without changing height", () => {
  const before = layoutFourPaneWindowCuts(100, 80, 10);
  const after = layoutFourPaneWindowCuts(140, 80, 10);

  assert.deepEqual(new Set(after.map((pane) => pane.width)), new Set([65]));
  assert.deepEqual(new Set(after.map((pane) => pane.height)), new Set([35]));
  assert.ok(after.every((pane, index) => Math.abs(pane.offsetY) > Math.abs(before[index]!.offsetY)));
});

test("increasing mullion thickness preserves four panes and widens the central cross", () => {
  const thin = layoutFourPaneWindowCuts(100, 80, 10);
  const thick = layoutFourPaneWindowCuts(100, 80, 20);

  assert.deepEqual(new Set(thick.map((pane) => pane.width)), new Set([40]));
  assert.deepEqual(new Set(thick.map((pane) => pane.height)), new Set([30]));
  assert.ok(thick.every((pane, index) => Math.abs(pane.offsetY) > Math.abs(thin[index]!.offsetY)));
  assert.ok(thick.every((pane, index) => Math.abs(pane.offsetZ) > Math.abs(thin[index]!.offsetZ)));
});

test("rejects an outer envelope that cannot contain four panes", () => {
  assert.deepEqual(layoutFourPaneWindowCuts(10, 80, 10), []);
  assert.deepEqual(layoutFourPaneWindowCuts(100, 8, 10), []);
});
