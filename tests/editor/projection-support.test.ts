import assert from "node:assert/strict";
import test from "node:test";
import * as THREE from "three";
import {
  completedSurfacePayload,
  createCompletedBoxUnionGeometry,
  createProjectionSupportView
} from "../../src/editor/projection-support.ts";
import { createEditorModel } from "../../src/editor/editor-state.ts";

function boundsOf(geometry: THREE.BufferGeometry): THREE.Box3 {
  geometry.computeBoundingBox();
  assert.ok(geometry.boundingBox);
  return geometry.boundingBox;
}

test("returns no proxy payload for an empty completed surface", () => {
  const geometry = new THREE.BufferGeometry();
  assert.equal(completedSurfacePayload(
    geometry,
    { baseX: 0, baseZ: 0, centerY: 0 },
    1
  ), null);
  geometry.dispose();
});

test("makes the wall and ground completion one authoritative box", () => {
  const geometry = createCompletedBoxUnionGeometry([
    new THREE.Box3(new THREE.Vector3(2, -2, 2), new THREE.Vector3(4, 2, 8))
  ], 0, 0);
  assert.deepEqual(boundsOf(geometry).min.toArray(), [0, -2, 0]);
  assert.deepEqual(boundsOf(geometry).max.toArray(), [4, 2, 8]);
});

test("preserves a box that already rests on both base planes", () => {
  const geometry = createCompletedBoxUnionGeometry([
    new THREE.Box3(new THREE.Vector3(0, -2, 0), new THREE.Vector3(2, 2, 6))
  ], 0, 0);
  assert.deepEqual(boundsOf(geometry).min.toArray(), [0, -2, 0]);
  assert.deepEqual(boundsOf(geometry).max.toArray(), [2, 2, 6]);
});

test("removes the internal outline between vertically joined boxes", () => {
  const geometry = createCompletedBoxUnionGeometry([
    new THREE.Box3(new THREE.Vector3(0, 0, 0), new THREE.Vector3(2, 2, 2)),
    new THREE.Box3(new THREE.Vector3(0, 0, 2), new THREE.Vector3(2, 2, 4))
  ], 0, 0);
  const edges = new THREE.EdgesGeometry(geometry, 1);
  const positions = edges.getAttribute("position");
  let middleEdges = 0;
  for (let index = 0; index < positions.count; index += 2) {
    if (Math.abs(positions.getZ(index) - 2) < 1e-6
      && Math.abs(positions.getZ(index + 1) - 2) < 1e-6) middleEdges += 1;
  }
  assert.equal(middleEdges, 0);
});

test("unions overlapping completed members into one stepped solid", () => {
  const geometry = createCompletedBoxUnionGeometry([
    new THREE.Box3(new THREE.Vector3(1, -2, 2), new THREE.Vector3(2, 2, 4)),
    new THREE.Box3(new THREE.Vector3(1, -1, 4), new THREE.Vector3(2, 1, 6))
  ], 0, 0);
  assert.deepEqual(boundsOf(geometry).min.toArray(), [0, -2, 0]);
  assert.deepEqual(boundsOf(geometry).max.toArray(), [2, 2, 6]);
});

test("colors the completed selection outline without exposing the source outline", () => {
  const group = new THREE.Group();
  const model = createEditorModel();
  const geometry = new THREE.BoxGeometry(2, 4, 6);
  const mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial());
  mesh.position.set(3, 0, 5);
  const edges = new THREE.LineSegments(
    new THREE.EdgesGeometry(geometry),
    new THREE.LineBasicMaterial()
  );
  mesh.add(edges);
  model.boxes.set("box", {
    id: "box",
    kind: "solid",
    mesh,
    edges,
    faceHighlights: new Map(),
    size: new THREE.Vector3(2, 4, 6)
  });
  model.selected.add("box");
  const view = createProjectionSupportView(group);
  view.sync(model, { baseX: 0, baseZ: 0, centerY: 0 });

  const outline = group.getObjectByName("completed-selection:box")!;
  assert.equal(outline.visible, true);
  view.setSelectionColor(0x123456);
  assert.equal(outline.visible, true);
  assert.equal((outline as THREE.LineSegments<THREE.BufferGeometry, THREE.LineDashedMaterial>).material.color.getHex(), 0x123456);
  assert.ok(outline.getObjectByName("selection-visible-edges"));
  assert.equal(edges.visible, false);
});

test("keeps completed black geometry at its origin during a transform preview", () => {
  const group = new THREE.Group();
  const model = createEditorModel();
  const geometry = new THREE.BoxGeometry(2, 4, 6);
  const mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial());
  mesh.position.set(3, 0, 5);
  const edges = new THREE.LineSegments(new THREE.EdgesGeometry(geometry), new THREE.LineBasicMaterial());
  mesh.add(edges);
  model.boxes.set("box", {
    id: "box", kind: "solid", mesh, edges, faceHighlights: new Map(), size: new THREE.Vector3(2, 4, 6)
  });
  model.selected.add("box");
  const frame = { baseX: 0, baseZ: 0, centerY: 0 };
  const view = createProjectionSupportView(group);
  view.sync(model, frame);
  const original = group.getObjectByName("completed-authoring-solid");

  view.setTransformPreviewActive(true);
  mesh.position.y += 20;
  view.sync(model, frame);
  assert.equal(group.getObjectByName("completed-authoring-solid"), original);

  view.setTransformPreviewActive(false);
  view.sync(model, frame);
  assert.notEqual(group.getObjectByName("completed-authoring-solid"), original);
});

test("hits and highlights a completion-only face as part of its semantic solid", () => {
  const group = new THREE.Group();
  const model = createEditorModel();
  const geometry = new THREE.BoxGeometry(2, 4, 6);
  const mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial());
  mesh.position.set(3, 0, 5);
  const edges = new THREE.LineSegments(
    new THREE.EdgesGeometry(geometry),
    new THREE.LineBasicMaterial()
  );
  mesh.add(edges);
  model.boxes.set("box", {
    id: "box",
    kind: "solid",
    mesh,
    edges,
    faceHighlights: new Map(),
    size: new THREE.Vector3(2, 4, 6)
  });
  const view = createProjectionSupportView(group);
  view.sync(model, { baseX: 0, baseZ: 0, centerY: 0 });

  const raycaster = new THREE.Raycaster(
    new THREE.Vector3(1, 10, 1),
    new THREE.Vector3(0, -1, 0)
  );
  const hit = view.hitTest(raycaster);
  assert.equal(hit?.sourceId, "box");
  assert.equal(hit?.highlightKey, "y:1");

  view.setHoveredFace(hit!.sourceId, hit!.highlightKey);
  const interaction = group.getObjectByName("completed-interaction:box")!;
  assert.equal(interaction.getObjectByName("face-highlight:y:1")?.visible, true);
});

test("clears completed visuals when the final solid is removed", () => {
  const group = new THREE.Group();
  const model = createEditorModel();
  const geometry = new THREE.BoxGeometry(2, 4, 6);
  const mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial());
  mesh.position.set(3, 0, 5);
  const edges = new THREE.LineSegments(
    new THREE.EdgesGeometry(geometry),
    new THREE.LineBasicMaterial()
  );
  mesh.add(edges);
  model.boxes.set("box", {
    id: "box",
    kind: "solid",
    mesh,
    edges,
    faceHighlights: new Map(),
    size: new THREE.Vector3(2, 4, 6)
  });
  model.selected.add("box");
  const view = createProjectionSupportView(group);
  const frame = { baseX: 0, baseZ: 0, centerY: 0 };
  view.sync(model, frame);

  model.boxes.clear();
  model.selected.clear();
  assert.doesNotThrow(() => view.sync(model, frame));
  assert.equal(group.getObjectByName("completed-authoring-solid"), undefined);
  assert.equal(group.getObjectByName("completed-interaction:box"), undefined);
  assert.equal(group.getObjectByName("completed-selection:box"), undefined);
});
