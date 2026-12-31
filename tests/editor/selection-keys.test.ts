import assert from "node:assert/strict";
import test from "node:test";
import { isDeselectKey } from "../../src/editor/selection-keys.ts";

const canvas = { tagName: "CANVAS", isContentEditable: false };
const input = { tagName: "INPUT", isContentEditable: false };

test("Escape deselects", () => {
  assert.equal(isDeselectKey({ key: "Escape", target: canvas }, false), true);
});

test("other keys do not deselect", () => {
  assert.equal(isDeselectKey({ key: "Delete", target: canvas }, false), false);
});

test("Escape while typing in a field leaves the selection", () => {
  assert.equal(isDeselectKey({ key: "Escape", target: input }, false), false);
  assert.equal(isDeselectKey({ key: "Escape", target: { tagName: "DIV", isContentEditable: true } }, false), false);
});

test("Escape with the template open only closes the template", () => {
  assert.equal(isDeselectKey({ key: "Escape", target: canvas }, true), false);
});
