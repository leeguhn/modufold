import assert from "node:assert/strict";
import test from "node:test";
import * as THREE from "three";
import { createEditorModel, type BoxRecord } from "../../src/editor/editor-state.ts";
import { createKirigamiRequestBuilder } from "../../src/editor/request-builder.ts";
import {
  layoutSteppedRoof,
  normalizedSteppedRoofProfile
} from "../../src/editor/roof-module.ts";
import {
  resizeStairWorldBoundary,
  resizeStairWorldBoundaryFromAnchor,
  stairEnvelope
} from "../../src/editor/stair-module.ts";

const roof = {
  min: { x: 10, y: 20, z: 0 },
  width: 120,
  runRise: 80,
  stepCount: 8,
  profile: "stepped-roof" as const,
  orientationQuarterTurns: 0 as const
};

test("a stepped roof is two mirrored equal-rise runs under one envelope", () => {
  const steps = layoutSteppedRoof(roof);
  assert.equal(steps.length, 16);
  assert.deepEqual(steps.slice(0, 8).map((step) => step.size.z), [10, 20, 30, 40, 50, 60, 70, 80]);
  assert.deepEqual(steps.slice(8).map((step) => step.size.z), [10, 20, 30, 40, 50, 60, 70, 80]);
  assert.equal(steps[7]!.position.y, 95);
  assert.equal(steps[15]!.position.y, 105);
  assert.deepEqual(stairEnvelope(roof), {
    min: { x: 10, y: 20, z: 0 },
    max: { x: 130, y: 180, z: 80 }
  });
});

test("changing roof steps preserves the outer roof dimensions", () => {
  const fourSteps = layoutSteppedRoof({ ...roof, stepCount: 4 });
  assert.equal(fourSteps.length, 8);
  assert.equal(fourSteps[0]!.size.y, 20);
  assert.equal(fourSteps[3]!.size.z, 80);
  assert.deepEqual(stairEnvelope({ ...roof, stepCount: 4 }), stairEnvelope(roof));
});

test("roof plan resizing keeps equal run and rise on both sides", () => {
  const resized = resizeStairWorldBoundary(roof, "y", 1, 240);
  assert.equal(resized.runRise, 120);
  assert.deepEqual(stairEnvelope(resized), {
    min: { x: 10, y: 20, z: 0 },
    max: { x: 130, y: 260, z: 120 }
  });
});

test("completed roof width resizing remains anchored to the wall fold plane", () => {
  const floatingRoof = { ...roof, min: { ...roof.min, x: 30 } };
  const resized = resizeStairWorldBoundaryFromAnchor(floatingRoof, "x", 0, 160);
  assert.equal(resized.width, 160);
  assert.deepEqual(stairEnvelope(resized), {
    min: { x: 0, y: 20, z: 0 },
    max: { x: 160, y: 180, z: 80 }
  });
});

test("the roof profile forms symmetric stepped slopes", () => {
  const profile = normalizedSteppedRoofProfile(2);
  assert.deepEqual(profile, [
    { run: 0, rise: 0 },
    { run: 2, rise: 0 },
    { run: 2, rise: 0.5 },
    { run: 1.5, rise: 0.5 },
    { run: 1.5, rise: 1 },
    { run: 1, rise: 1 },
    { run: 0.5, rise: 1 },
    { run: 0.5, rise: 0.5 },
    { run: 0, rise: 0.5 },
    { run: 0, rise: 0 }
  ]);
});

test("the engine request preserves one stepped-roof module across its boxes", () => {
  const model = createEditorModel();
  const moduleId = "Roof 01";
  model.stairModules.set(moduleId, {
    ...roof,
    id: moduleId,
    name: "roof 1",
    boxIds: ["Roof 01:step-00", "Roof 01:step-01"]
  });
  for (const [stepIndex, id] of model.stairModules.get(moduleId)!.boxIds.entries()) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial());
    mesh.position.set(10, 20 + stepIndex * 10, 5 + stepIndex * 5);
    const record: BoxRecord = {
      id,
      kind: "solid",
      mesh,
      edges: new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial()),
      faceHighlights: new Map(),
      size: new THREE.Vector3(120, 10, 10),
      moduleId,
      stepIndex
    };
    model.boxes.set(id, record);
  }
  const request = createKirigamiRequestBuilder({
    getAuthoringFrame: () => ({ baseX: 0, baseZ: 0, centerY: 0 }),
    getAxisOrder: () => "XZ",
    getFoldAngleDegrees: () => 90,
    getInputScale: () => 1,
    getWallWidth: () => 210,
    model
  }).build();

  assert.equal(request.solids.length, 2);
  assert.equal(request.solids.every((solid) => solid.module?.kind === "stepped-roof"), true);
  assert.equal(request.solids.every((solid) => solid.module?.id === moduleId), true);
  assert.deepEqual(request.solids.map((solid) => solid.module?.stepIndex), [0, 1]);
  assert.equal(request.solids[0]!.module?.stepCount, 8);
});
