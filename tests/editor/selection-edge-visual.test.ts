import assert from "node:assert/strict";
import test from "node:test";
import * as THREE from "three";
import {
  addVisibleSelectionEdges,
  SELECTION_EDGE_MIN_WIDTH,
  SELECTION_EDGE_WIDTH,
  selectionEdgeWidthForCameraDistance,
  selectionPulseColor,
  setSelectionEdgeColor,
  setSelectionEdgeWidth
} from "../../src/editor/selection-edge-visual.ts";
import { LineSegments2 } from "three/addons/lines/LineSegments2.js";

test("selection color completes a slower black-to-blue pulse over 1.5 seconds", () => {
  assert.equal(selectionPulseColor(0, false).getHex(), 0x222222);
  assert.equal(selectionPulseColor(750, false).getHex(), 0x1670ff);
  assert.equal(selectionPulseColor(1500, false).getHex(), 0x222222);
  assert.equal(selectionPulseColor(125, true).getHex(), 0x1670ff);
});

test("selection width grows from a readable minimum to the current maximum while zooming in", () => {
  assert.equal(selectionEdgeWidthForCameraDistance(260, 260), SELECTION_EDGE_WIDTH);
  assert.equal(selectionEdgeWidthForCameraDistance(1040, 260), SELECTION_EDGE_MIN_WIDTH);
  assert.equal(
    selectionEdgeWidthForCameraDistance(650, 260),
    (SELECTION_EDGE_MIN_WIDTH + SELECTION_EDGE_WIDTH) / 2
  );
});

test("selection outlines combine dashed occluded edges with solid visible edges", () => {
  const outline = new THREE.LineSegments(
    new THREE.EdgesGeometry(new THREE.BoxGeometry()),
    new THREE.LineDashedMaterial({ color: 0x222222, depthTest: false })
  );
  addVisibleSelectionEdges(outline);
  setSelectionEdgeColor(outline, 0x1670ff);
  setSelectionEdgeWidth(outline, SELECTION_EDGE_MIN_WIDTH);

  const occluded = outline.getObjectByName("selection-occluded-edges") as LineSegments2;
  const visible = outline.getObjectByName("selection-visible-edges") as LineSegments2;
  assert.ok(occluded);
  assert.ok(visible);
  assert.equal(outline.material.depthTest, false);
  assert.equal(outline.material.visible, false);
  assert.equal(occluded.material.depthTest, false);
  assert.equal(occluded.material.dashed, true);
  assert.equal(occluded.material.linewidth, SELECTION_EDGE_MIN_WIDTH);
  assert.equal(visible.material.depthTest, true);
  assert.equal(visible.material.dashed, false);
  assert.equal(visible.material.linewidth, SELECTION_EDGE_MIN_WIDTH);
  assert.equal(outline.material.color.getHex(), 0x1670ff);
  assert.equal(occluded.material.color.getHex(), 0x1670ff);
  assert.equal(visible.material.color.getHex(), 0x1670ff);
});

test("resting structural edges retain the ordinary thin line pass", () => {
  const outline = new THREE.LineSegments(
    new THREE.EdgesGeometry(new THREE.BoxGeometry()),
    new THREE.LineDashedMaterial({ color: 0x222222, depthTest: false })
  );
  addVisibleSelectionEdges(outline, 1);

  assert.equal(outline.material.visible, true);
  assert.equal(outline.getObjectByName("selection-occluded-edges"), undefined);
  const visible = outline.getObjectByName("selection-visible-edges");
  assert.ok(visible instanceof THREE.LineSegments);
  assert.equal(visible.material instanceof THREE.LineBasicMaterial, true);
});
