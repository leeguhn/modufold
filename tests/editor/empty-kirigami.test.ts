import assert from "node:assert/strict";
import test from "node:test";
import { createEmptyA4Template, isEmptyKirigamiRequest } from "../../src/editor/empty-kirigami.ts";
import type { KirigamiRequest } from "../../src/editor/protocol.ts";

function request(overrides: Partial<KirigamiRequest> = {}): KirigamiRequest {
  return {
    protocolVersion: "0.1",
    units: "millimeters",
    solids: [],
    cuts: [],
    engine: {
      axisOrder: "XZ",
      baseX: 0,
      baseZ: 0,
      paperCenterY: 0,
      inputScale: 1,
      foldAngleDegrees: 90,
      angularToleranceDegrees: 5,
      minimumArea: 0
    },
    ...overrides
  };
}

test("an empty or orphan-cut request uses the blank host-sheet result", () => {
  assert.equal(isEmptyKirigamiRequest(request()), true);
  assert.equal(isEmptyKirigamiRequest(request({
    cuts: [{
      id: "orphan",
      primitive: "rectangle-cut",
      plane: "YZ",
      target: "auto",
      size: [10, 10],
      transform: { position: [0, 0, 0] }
    }]
  })), true);
});

test("a solid or host-wall opening still requires engine conversion", () => {
  assert.equal(isEmptyKirigamiRequest(request({
    solids: [{
      id: "box",
      primitive: "box",
      size: [10, 10, 10],
      transform: { position: [0, 0, 0], rotationDegrees: [0, 0, 0] }
    }]
  })), false);
  assert.equal(isEmptyKirigamiRequest(request({
    cuts: [{
      id: "door",
      primitive: "rectangle-cut",
      plane: "YZ",
      target: "host-wall",
      size: [10, 20],
      transform: { position: [0, 0, 0] }
    }]
  })), false);
});

test("the blank template is an A4 sheet with only its center fold", () => {
  const template = createEmptyA4Template();
  assert.deepEqual(template.paperBounds, { minX: 0, minY: 0, maxX: 297, maxY: 210 });
  assert.equal(template.spineX, 148.5);
  assert.deepEqual(template.spine.points, [[148.5, 0, 0], [148.5, 210, 0]]);
  assert.deepEqual(template.panelMeshes, []);
  assert.deepEqual(template.hinges, []);
});
