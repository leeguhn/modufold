import assert from "node:assert/strict";
import test from "node:test";

import {
  kirigamiRequestSignature,
  type KirigamiRequest
} from "../../src/editor/protocol.ts";

function request(): KirigamiRequest {
  return {
    protocolVersion: "0.1",
    units: "millimeters",
    solids: [{
      id: "Box 01",
      primitive: "box",
      size: [300, 260, 180],
      transform: {
        position: [-80, 40, 90],
        rotationDegrees: [0, 0, 0]
      }
    }],
    engine: {
      axisOrder: "XZ",
      baseX: -475,
      baseZ: 0,
      paperCenterY: 87.5,
      inputScale: 0.1317931981171384,
      foldAngleDegrees: 90,
      angularToleranceDegrees: 5,
      minimumArea: 0
    }
  };
}

test("a changed box dimension invalidates a prior engine result", () => {
  const before = request();
  const after = request();
  after.solids[0].size[0] = 700;

  assert.notEqual(
    kirigamiRequestSignature(before),
    kirigamiRequestSignature(after)
  );
});

test("a changed box position invalidates a prior engine result", () => {
  const before = request();
  const after = request();
  after.solids[0].transform.position[2] = 240;

  assert.notEqual(
    kirigamiRequestSignature(before),
    kirigamiRequestSignature(after)
  );
});

test("a changed rectangle cut invalidates a prior engine result", () => {
  const before = request();
  const after = request();
  before.cuts = [{
    id: "Cut 01",
    primitive: "rectangle-cut",
    plane: "YZ",
    size: [80, 120],
    transform: { position: [70, 40, 90] }
  }];
  after.cuts = [{
    id: "Cut 01",
    primitive: "rectangle-cut",
    plane: "YZ",
    size: [80, 160],
    transform: { position: [70, 40, 90] }
  }];

  assert.notEqual(
    kirigamiRequestSignature(before),
    kirigamiRequestSignature(after)
  );
});

test("a changed arch rise invalidates a prior engine result", () => {
  const before = request();
  const after = request();
  before.cuts = [{
    id: "Arch 01",
    primitive: "arch-cut",
    plane: "YZ",
    size: [80, 120],
    rise: 40,
    transform: { position: [70, 40, 90] }
  }];
  after.cuts = [{
    id: "Arch 01",
    primitive: "arch-cut",
    plane: "YZ",
    size: [80, 120],
    rise: 30,
    transform: { position: [70, 40, 90] }
  }];

  assert.notEqual(
    kirigamiRequestSignature(before),
    kirigamiRequestSignature(after)
  );
});

test("an unchanged authored scene can reuse its generated result", () => {
  assert.equal(
    kirigamiRequestSignature(request()),
    kirigamiRequestSignature(request())
  );
});
