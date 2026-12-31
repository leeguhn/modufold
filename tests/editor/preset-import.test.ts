import assert from "node:assert/strict";
import test from "node:test";
import { editorStateFromPreset, parseKirigamiPreset } from "../../src/editor/preset-import.ts";
import type { KirigamiModulePreset } from "../../src/editor/preset.ts";

function legacyPreset(): KirigamiModulePreset {
  return {
    schema: "kirigami-module-preset",
    version: "0.1",
    name: "Legacy",
    createdAt: "2026-10-26T00:00:00.000Z",
    authoring: {
      paper: { format: "A4", foldDimension: "long" },
      snap: {
        enabled: true,
        percentage: 0.025,
        origin: { x: 0, y: 0, z: 0 },
        step: { x: 1, y: 1, z: 1 }
      }
    },
    request: {
      protocolVersion: "0.1",
      units: "millimeters",
      solids: [{
        id: "Box 01",
        primitive: "box",
        size: [20, 30, 40],
        transform: { position: [10, 15, 20], rotationDegrees: [0, 0, 90] }
      }],
      cuts: [
        { id: "Window 01:bottom-left", primitive: "rectangle-cut", plane: "YZ", size: [8, 10], transform: { position: [20, -5, 9] } },
        { id: "Window 01:bottom-right", primitive: "rectangle-cut", plane: "YZ", size: [8, 10], transform: { position: [20, 5, 9] } },
        { id: "Window 01:top-left", primitive: "rectangle-cut", plane: "YZ", size: [8, 10], transform: { position: [20, -5, 21] } },
        { id: "Window 01:top-right", primitive: "rectangle-cut", plane: "YZ", size: [8, 10], transform: { position: [20, 5, 21] } }
      ],
      engine: {
        axisOrder: "XZ",
        baseX: 0,
        baseZ: 0,
        paperCenterY: 0,
        inputScale: 1,
        foldAngleDegrees: 90,
        angularToleranceDegrees: 5,
        minimumArea: 0
      }
    }
  };
}

test("rejects unrelated JSON instead of clearing the editor", () => {
  assert.throws(() => parseKirigamiPreset({ schema: "something-else" }), /not a supported ModuFold/u);
});

test("imports legacy request-only presets and reconstructs four-pane windows", () => {
  const state = editorStateFromPreset(legacyPreset());
  assert.equal(state.boxes.length, 2);
  assert.equal(state.boxes[0]?.rotation[2], Math.PI / 2);
  assert.deepEqual(state.boxes[1], {
    id: "Window 01",
    kind: "cut",
    size: [1, 18, 22],
    position: [20, 0, 15],
    rotation: [0, 0, 0],
    cutPattern: "window-four-pane",
    mullionSize: 2,
    facadeSource: undefined
  });
});

test("prefers the lossless editor state stored by current presets", () => {
  const preset = legacyPreset();
  const embedded = editorStateFromPreset(preset);
  embedded.boxes[0]!.id = "Exact semantic state";
  preset.authoring.editor = embedded;
  assert.strictEqual(editorStateFromPreset(preset), embedded);
});
