import assert from "node:assert/strict";
import test from "node:test";
import * as THREE from "three";
import {
  createKirigamiInteractionView,
  toCompletedKirigamiProxyMatrix,
  toKirigamiProxyTransform
} from "../../src/editor/kirigami-interaction-view.ts";

test("maps a semantic box into the fitted kirigami coordinate frame", () => {
  const transform = toKirigamiProxyTransform(
    "box",
    new THREE.Vector3(40, 60, 80),
    new THREE.Vector3(30, 50, 70),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, Math.PI / 2)),
    { baseX: 10, centerY: 20, baseZ: 30 },
    0.5
  );

  assert.deepEqual(transform.position, [10, 15, 20]);
  assert.deepEqual(transform.size, [20, 30, 40]);
  assert.ok(Math.abs(transform.quaternion[2] - Math.SQRT1_2) < 1e-10);
  assert.ok(Math.abs(transform.quaternion[3] - Math.SQRT1_2) < 1e-10);
});

test("completed prism preview keeps the wall and ground anchors fixed", () => {
  const frame = { baseX: 0, centerY: 0, baseZ: 0 };
  const baseline = toCompletedKirigamiProxyMatrix(
    new THREE.Vector3(20, 40, 30),
    new THREE.Vector3(20, 0, 25),
    new THREE.Quaternion(),
    frame,
    1
  );
  const resized = toCompletedKirigamiProxyMatrix(
    new THREE.Vector3(45, 40, 60),
    new THREE.Vector3(22.5, 0, 30),
    new THREE.Quaternion(),
    frame,
    1
  );
  const preview = resized.clone().multiply(baseline.clone().invert());

  const anchoredCorner = new THREE.Vector3(0, -20, 0).applyMatrix4(preview);
  assert.ok(anchoredCorner.distanceTo(new THREE.Vector3(0, -20, 0)) < 1e-8);
  assert.ok(
    new THREE.Vector3(30, 20, 40)
      .applyMatrix4(preview)
      .distanceTo(new THREE.Vector3(45, 20, 60)) < 1e-8
  );
});

function rayThrough(target: THREE.Vector3): THREE.Raycaster {
  return new THREE.Raycaster(
    new THREE.Vector3(500, target.y, target.z),
    new THREE.Vector3(-1, 0, 0)
  );
}

test("prioritizes a semantic opening over a coplanar solid", () => {
  const group = new THREE.Group();
  const view = createKirigamiInteractionView(group);
  view.sync([
    {
      id: "wall",
      position: [0, 0, 0],
      profile: { kind: "box" },
      quaternion: [0, 0, 0, 1],
      size: [10, 160, 100]
    },
    {
      id: "door",
      position: [5, 0, 0],
      profile: { kind: "cut", cutPattern: "door", width: 40, height: 60 },
      quaternion: [0, 0, 0, 1],
      size: [1, 40, 60]
    }
  ]);

  assert.equal(view.sourceIdAtRaycaster(rayThrough(new THREE.Vector3())), "door");

  const cutMesh = group.getObjectByName("kirigami-interaction:door") as THREE.Mesh<
    THREE.BufferGeometry,
    THREE.MeshBasicMaterial
  >;
  assert.equal(cutMesh.material.colorWrite, false);
  view.setSelectedSourceIds(["door"]);
  assert.equal(cutMesh.material.colorWrite, true);
  assert.equal(cutMesh.material.opacity, 0.46);
  view.setSelectedSourceIds([]);
  assert.equal(cutMesh.material.colorWrite, false);
});

test("shows selection outlines for every selected kirigami proxy", () => {
  const group = new THREE.Group();
  const view = createKirigamiInteractionView(group);
  view.sync(["left", "right"].map((id, index) => ({
    id,
    position: [0, index * 60, 0] as [number, number, number],
    profile: { kind: "box" as const },
    quaternion: [0, 0, 0, 1] as [number, number, number, number],
    size: [10, 40, 40] as [number, number, number]
  })));

  view.setSelectedSourceIds(["left", "right"]);

  assert.equal(group.getObjectByName("kirigami-selection:left")?.visible, true);
  assert.equal(group.getObjectByName("kirigami-selection:right")?.visible, true);
  assert.ok(group.getObjectByName("kirigami-selection:left")?.getObjectByName("selection-visible-edges"));
  assert.ok(group.getObjectByName("kirigami-selection:right")?.getObjectByName("selection-visible-edges"));
});

test("uses completed world edges for a kirigami selection outline", () => {
  const group = new THREE.Group();
  const view = createKirigamiInteractionView(group);
  const completedEdges = [
    0, -20, 0, 10, -20, 0,
    10, -20, 0, 10, 20, 0
  ];
  view.sync([{
    id: "box",
    position: [8, 0, 12],
    profile: { kind: "box" },
    quaternion: [0, 0, 0, 1],
    selectionEdgePositions: completedEdges,
    size: [4, 20, 6]
  }]);
  view.setSelectedSourceIds(["box"]);

  const outline = group.getObjectByName("kirigami-selection:box") as THREE.LineSegments;
  assert.equal(outline.visible, true);
  assert.deepEqual(Array.from(outline.geometry.getAttribute("position").array), completedEdges);
  assert.deepEqual(outline.position.toArray(), [0, 0, 0]);
  assert.deepEqual(outline.scale.toArray(), [1, 1, 1]);
});

test("uses a completed solid as the kirigami hit and highlight surface", () => {
  const group = new THREE.Group();
  const view = createKirigamiInteractionView(group);
  const completed = new THREE.BoxGeometry(10, 40, 30);
  completed.translate(5, 0, 15);
  const surfacePositions = Array.from(completed.getAttribute("position").array, Number);
  const surfaceIndices = completed.getIndex()
    ? Array.from(completed.getIndex()!.array, Number)
    : undefined;
  view.sync([{
    id: "box",
    position: [5, 0, 25],
    profile: { kind: "box" },
    quaternion: [0, 0, 0, 1],
    size: [10, 40, 10],
    surfaceIndices,
    surfacePositions
  }]);

  const hit = view.hitTest(rayThrough(new THREE.Vector3(5, 0, 5)));
  assert.equal(hit?.sourceId, "box", "the completion-only lower area must be interactive");
  view.setHoveredFace(hit!.sourceId, hit!.highlightKey);

  const proxy = group.getObjectByName("kirigami-interaction:box") as THREE.Mesh;
  assert.deepEqual(proxy.position.toArray(), [0, 0, 0]);
  const highlight = proxy.getObjectByName(`face-highlight:${hit!.highlightKey}`) as THREE.Mesh;
  assert.equal(highlight.visible, true);
  highlight.geometry.computeBoundingBox();
  assert.equal(highlight.geometry.boundingBox?.min.z, 0);
  assert.equal(highlight.geometry.boundingBox?.max.z, 30);
  completed.dispose();
});

test("uses the current arcade silhouette as its folded interaction proxy", () => {
  const group = new THREE.Group();
  const view = createKirigamiInteractionView(group);
  view.sync([{
    id: "arcade",
    position: [0, 0, 0],
    profile: {
      kind: "arcade",
      width: 160,
      height: 100,
      parameters: {
        archCount: 3,
        pierThickness: 20,
        supports: "none",
        topSupportHeight: 20,
        bottomSupportHeight: 20
      }
    },
    quaternion: [0, 0, 0, 1],
    size: [10, 160, 100]
  }]);

  assert.equal(
    view.hitTest(rayThrough(new THREE.Vector3(0, -75, 0)))?.sourceId,
    "arcade"
  );
  assert.equal(
    view.hitTest(rayThrough(new THREE.Vector3(0, 0, 0))),
    null,
    "the center opening must remain negative space"
  );
});

test("maps cut edge points through the fitted proxy transform", () => {
  const group = new THREE.Group();
  const view = createKirigamiInteractionView(group);
  view.sync([{
    id: "window",
    position: [10, 20, 30],
    profile: { kind: "cut", cutPattern: "window-four-pane", width: 40, height: 60 },
    quaternion: [0, 0, 0, 1],
    size: [1, 40, 60]
  }]);

  assert.deepEqual(
    view.worldPoint("window", new THREE.Vector3(0, 0.5, 0.5))?.toArray(),
    [10, 40, 60]
  );
});
