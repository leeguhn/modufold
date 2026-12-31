import * as THREE from "three";
import { LineMaterial } from "three/addons/lines/LineMaterial.js";
import { LineSegments2 } from "three/addons/lines/LineSegments2.js";
import { LineSegmentsGeometry } from "three/addons/lines/LineSegmentsGeometry.js";
import { RESTING_EDGE_COLOR, SELECTION_OUTLINE_COLOR } from "./editor-constants.ts";

export type SelectionEdgeOutline = THREE.LineSegments<THREE.BufferGeometry, THREE.LineDashedMaterial>;

const VISIBLE_EDGE_NAME = "selection-visible-edges";
const OCCLUDED_EDGE_NAME = "selection-occluded-edges";
export const SELECTION_EDGE_MIN_WIDTH = 1.35;
export const SELECTION_EDGE_WIDTH = 2.5;
export const SELECTION_PULSE_CYCLE_MS = 1500;
const SELECTION_WIDTH_MAX_DISTANCE_RATIO = 4;
const restingColor = new THREE.Color(RESTING_EDGE_COLOR);
const selectedColor = new THREE.Color(SELECTION_OUTLINE_COLOR);
const pulseColor = new THREE.Color();

export function addVisibleSelectionEdges(
  outline: SelectionEdgeOutline,
  lineWidth = SELECTION_EDGE_WIDTH
): void {
  if (lineWidth <= 1) {
    const visibleEdges = new THREE.LineSegments(
      outline.geometry,
      new THREE.LineBasicMaterial({
        color: outline.material.color,
        depthTest: true,
        depthWrite: false,
        transparent: true,
        opacity: outline.material.opacity
      })
    );
    visibleEdges.name = VISIBLE_EDGE_NAME;
    visibleEdges.renderOrder = outline.renderOrder + 1;
    visibleEdges.raycast = () => undefined;
    outline.add(visibleEdges);
    return;
  }

  const wideGeometry = new LineSegmentsGeometry().fromLineSegments(outline);
  const occludedEdges = new LineSegments2(
    wideGeometry,
    new LineMaterial({
      color: outline.material.color,
      dashed: true,
      dashSize: outline.material.dashSize,
      gapSize: outline.material.gapSize,
      depthTest: false,
      depthWrite: false,
      linewidth: lineWidth,
      transparent: true,
      opacity: outline.material.opacity
    })
  );
  occludedEdges.computeLineDistances();
  occludedEdges.name = OCCLUDED_EDGE_NAME;
  occludedEdges.renderOrder = outline.renderOrder;
  occludedEdges.raycast = () => undefined;
  outline.add(occludedEdges);

  const visibleEdges = new LineSegments2(
    wideGeometry,
    new LineMaterial({
      color: outline.material.color,
      depthTest: true,
      depthWrite: false,
      linewidth: lineWidth,
      transparent: true,
      opacity: outline.material.opacity
    })
  );
  visibleEdges.name = VISIBLE_EDGE_NAME;
  visibleEdges.renderOrder = outline.renderOrder + 1;
  visibleEdges.raycast = () => undefined;
  outline.add(visibleEdges);
  outline.material.visible = false;
}

export function setSelectionEdgeColor(outline: SelectionEdgeOutline, color: THREE.ColorRepresentation): void {
  outline.material.color.set(color);
  const occludedEdges = outline.getObjectByName(OCCLUDED_EDGE_NAME) as LineSegments2 | undefined;
  const visibleEdges = outline.getObjectByName(VISIBLE_EDGE_NAME) as
    | LineSegments2
    | THREE.LineSegments<THREE.BufferGeometry, THREE.LineBasicMaterial>
    | undefined;
  occludedEdges?.material.color.set(color);
  visibleEdges?.material.color.set(color);
}

export function setSelectionEdgeWidth(outline: SelectionEdgeOutline, lineWidth: number): void {
  const occludedEdges = outline.getObjectByName(OCCLUDED_EDGE_NAME);
  const visibleEdges = outline.getObjectByName(VISIBLE_EDGE_NAME);
  if (occludedEdges instanceof LineSegments2) occludedEdges.material.linewidth = lineWidth;
  if (visibleEdges instanceof LineSegments2) visibleEdges.material.linewidth = lineWidth;
}

export function selectionEdgeWidthForCameraDistance(
  cameraDistance: number,
  minimumCameraDistance: number
): number {
  const safeMinimum = Math.max(1, minimumCameraDistance);
  const distanceRatio = Math.max(1, cameraDistance / safeMinimum);
  const zoomAmount = THREE.MathUtils.clamp(
    (SELECTION_WIDTH_MAX_DISTANCE_RATIO - distanceRatio) /
      (SELECTION_WIDTH_MAX_DISTANCE_RATIO - 1),
    0,
    1
  );
  return THREE.MathUtils.lerp(SELECTION_EDGE_MIN_WIDTH, SELECTION_EDGE_WIDTH, zoomAmount);
}

export function selectionPulseColor(time: number, transforming: boolean): THREE.Color {
  if (transforming) return pulseColor.copy(selectedColor);
  const amount = (1 - Math.cos((time / SELECTION_PULSE_CYCLE_MS) * Math.PI * 2)) / 2;
  return pulseColor.copy(restingColor).lerp(selectedColor, amount);
}

export function disposeSelectionEdgeOutline(outline: SelectionEdgeOutline): void {
  const occludedEdges = outline.getObjectByName(OCCLUDED_EDGE_NAME) as LineSegments2 | undefined;
  const visibleEdges = outline.getObjectByName(VISIBLE_EDGE_NAME) as
    | LineSegments2
    | THREE.LineSegments<THREE.BufferGeometry, THREE.LineBasicMaterial>
    | undefined;
  occludedEdges?.geometry.dispose();
  occludedEdges?.material.dispose();
  visibleEdges?.material.dispose();
  outline.geometry.dispose();
  outline.material.dispose();
}
