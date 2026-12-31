import assert from "node:assert/strict";
import test from "node:test";
import { resolveEditablePanelSourceId } from "../../src/editor/panel-provenance.ts";

const records = new Map([
  ["box", { kind: "solid" as const }],
  ["stair-step", { kind: "solid" as const, moduleId: "stair" }],
  ["arcade", { kind: "solid" as const, solidPattern: "arcade" as const }],
  ["door", { kind: "cut" as const }]
]);

test("resolves a panel owned by one ordinary semantic box", () => {
  assert.equal(resolveEditablePanelSourceId(["box", "box"], records), "box");
  assert.equal(resolveEditablePanelSourceId(["arcade"], records), "arcade");
});

test("resolves multiple stair solids that belong to one semantic module", () => {
  const stairRecords = new Map([
    ["step-2", { kind: "solid" as const, moduleId: "stair", stepIndex: 1 }],
    ["step-1", { kind: "solid" as const, moduleId: "stair", stepIndex: 0 }]
  ]);
  assert.equal(resolveEditablePanelSourceId(["step-1", "step-2"], stairRecords), "step-1");
});

test("refuses provenance shared by unrelated modules", () => {
  assert.equal(resolveEditablePanelSourceId(["box", "stair-step"], records), null);
  assert.equal(resolveEditablePanelSourceId(["door"], records), null);
});
