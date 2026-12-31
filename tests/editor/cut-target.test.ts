import assert from "node:assert/strict";
import test from "node:test";

import { classifyRectangleCutTarget } from "../../src/editor/cut-target.ts";

test("routes a cutter flush with the authoring wall to the host sheet", () => {
  assert.equal(classifyRectangleCutTarget(-260, -260), "host-wall");
  assert.equal(classifyRectangleCutTarget(-260 + 1e-7, -260), "host-wall");
});

test("keeps cutters on generated module faces in automatic panel routing", () => {
  assert.equal(classifyRectangleCutTarget(-52, -260), "auto");
});
