import assert from "node:assert/strict";
import test from "node:test";
import { buildKirigamiModulePreset } from "../../src/editor/preset.ts";

test("exports a versioned preset with the engine request intact", () => {
  const request = {
    protocolVersion: "0.1" as const,
    units: "millimeters" as const,
    solids: [{
      id: "Box 01",
      primitive: "box" as const,
      module: {
        id: "stair-01",
        kind: "stair" as const,
        stepIndex: 0,
        stepCount: 5,
        orientationQuarterTurns: 2 as const,
        landingLength: 75
      },
      size: [200, 100, 200] as [number, number, number],
      transform: {
        position: [0, 100, 100] as [number, number, number],
        rotationDegrees: [0, 0, 0] as [number, number, number]
      }
    }],
    engine: {
      axisOrder: "XZ" as const,
      baseX: -100,
      baseZ: 0,
      paperCenterY: 0,
      inputScale: 0.5,
      foldAngleDegrees: 90,
      angularToleranceDegrees: 5,
      minimumArea: 0
    }
  };
  const preset = buildKirigamiModulePreset({
    name: "Stair study",
    createdAt: "2026-08-25T00:00:00.000Z",
    request,
    snapGrid: {
      origin: { x: -100, y: -200, z: 0 },
      step: { x: 10, y: 15, z: 10 }
    },
    snapEnabled: true,
    snapPercentage: 0.025
  });

  assert.equal(preset.schema, "kirigami-module-preset");
  assert.equal(preset.version, "0.1");
  assert.equal(preset.authoring.snap.percentage, 0.025);
  assert.strictEqual(preset.request, request);
  assert.deepEqual(preset.request.solids[0]?.module, {
    id: "stair-01",
    kind: "stair",
    stepIndex: 0,
    stepCount: 5,
    orientationQuarterTurns: 2,
    landingLength: 75
  });
});
