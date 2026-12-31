import * as THREE from "three";
import { layoutArchCurve, layoutArchOutline } from "./arch-module.ts";
import {
  arcadeHasBottomSupport,
  arcadeHasTopSupport,
  layoutArcadeProfileLoops,
  minimumArcadeWidth,
  type ArcadeParameters
} from "./arcade-module.ts";
import {
  ACTIVE_EDGE_COLOR,
  ACTIVE_FACE_COLOR,
  COPIED_EDGE_COLOR,
  MIN_BOX_SIZE,
  RESTING_EDGE_COLOR,
  SELECTION_OUTLINE_COLOR
} from "./editor-constants.ts";
import type {
  BoxRecord,
  CopiedSource,
  CutPattern,
  EditorModel,
  StairModule
} from "./editor-state.ts";
import type { Vector3Tuple } from "./protocol.ts";
import {
  layoutSteppedRoof,
  normalizedSteppedRoofEdgeSegments,
  normalizedSteppedRoofProfile
} from "./roof-module.ts";
import {
  clampStepCount,
  layoutEqualStair,
  normalizedStairEdgeSegments,
  normalizedStairProfile,
  type StairModuleState
} from "./stair-module.ts";
import { AXIS_NAMES, type AxisName } from "./translation-gizmo.ts";
import { addVisibleSelectionEdges, disposeSelectionEdgeOutline } from "./selection-edge-visual.ts";

interface AddBoxOptions {
  facadeSource?: BoxRecord["facadeSource"];
  moduleId?: string;
  solidPattern?: "facade";
  stepIndex?: number;
  skipSnap?: boolean;
}

interface ModuleSceneOptions {
  constrainRecord(record: BoxRecord): void;
  getActiveResize(): { moduleId: string; highlightKey: string } | null;
  getCopiedSource(): CopiedSource | null;
  hasAuthoringGuide(): boolean;
  isSnapEnabled(): boolean;
  markResultStale(): void;
  model: EditorModel;
  setPrimarySelection(id: string | null): void;
  snapRecord(record: BoxRecord): void;
  sourceGroup: THREE.Group;
  updateMetrics(): void;
  updateSelection(): void;
}

export interface ModuleScene {
  addBox(id: string, size: Vector3Tuple, position: Vector3Tuple, options?: AddBoxOptions): void;
  addArcadeRecord(
    id: string,
    size: Vector3Tuple,
    position: Vector3Tuple,
    parameters: ArcadeParameters,
    facadeSource?: BoxRecord["facadeSource"],
    facadeParentId?: string
  ): void;
  addRectangleCutRecord(
    id: string,
    width: number,
    height: number,
    position: THREE.Vector3,
    cutPattern?: CutPattern,
    mullionSize?: number,
    facadeSource?: BoxRecord["facadeSource"],
    facadeParentId?: string
  ): void;
  applyStairLayout(module: StairModule): void;
  ensureStairVisual(module: StairModule): void;
  rebuildStairModule(module: StairModule): void;
  refreshCutVisual(record: BoxRecord): void;
  refreshArcadeVisual(record: BoxRecord): void;
  removeBoxRecord(id: string): void;
  removeStairVisual(moduleId: string): void;
  syncStairVisual(module: StairModule): void;
}

export function createModuleScene(options: ModuleSceneOptions): ModuleScene {
  const { boxes, outlines, selected, stairVisuals } = options.model;

  function addBox(
    id: string,
    size: Vector3Tuple,
    position: Vector3Tuple,
    addOptions: AddBoxOptions = {}
  ): void {
    const geometry = new THREE.BoxGeometry(1, 1, 1);
    const material = new THREE.MeshStandardMaterial({
      color: boxes.size % 2 === 0 ? 0xd8d8d8 : 0xe3e3e3,
      roughness: 0.82,
      metalness: 0,
      opacity: 0.78,
      transparent: true,
      polygonOffset: true,
      polygonOffsetFactor: 1,
      polygonOffsetUnits: 1
    });
    const mesh = new THREE.Mesh(geometry, material);
    const faceHighlights = createFaceHighlightMeshes(geometry, classifyBoxLocalFace);
    faceHighlights.forEach((highlight) => mesh.add(highlight));
    const edges = new THREE.LineSegments(
      createBoxEdgeGeometry(),
      new THREE.LineBasicMaterial({ color: 0xffffff, vertexColors: true, transparent: true, opacity: 0.9 })
    );
    edges.renderOrder = 2;
    mesh.add(edges);
    if (addOptions.moduleId) {
      material.visible = false;
      edges.visible = false;
    }
    mesh.name = id;
    mesh.position.fromArray(position);
    mesh.scale.fromArray(size);
    options.sourceGroup.add(mesh);
    const record: BoxRecord = {
      id,
      kind: "solid",
      mesh,
      edges,
      faceHighlights,
      size: new THREE.Vector3(...size),
      facadeSource: addOptions.facadeSource,
      solidPattern: addOptions.solidPattern,
      moduleId: addOptions.moduleId,
      stepIndex: addOptions.stepIndex
    };
    boxes.set(id, record);
    if (options.isSnapEnabled() && options.hasAuthoringGuide() && !addOptions.skipSnap) {
      options.snapRecord(record);
    }
    options.markResultStale();
    options.updateMetrics();
  }

  function addArcadeRecord(
    id: string,
    size: Vector3Tuple,
    position: Vector3Tuple,
    parameters: ArcadeParameters,
    facadeSource?: BoxRecord["facadeSource"],
    facadeParentId?: string
  ): void {
    const geometry = createArcadeGeometry(size[1], size[2], parameters);
    const material = new THREE.MeshStandardMaterial({
      color: boxes.size % 2 === 0 ? 0xd8d8d8 : 0xe3e3e3,
      roughness: 0.82,
      metalness: 0,
      opacity: 0.78,
      transparent: true,
      polygonOffset: true,
      polygonOffsetFactor: 1,
      polygonOffsetUnits: 1
    });
    const mesh = new THREE.Mesh(geometry, material);
    const faceHighlights = createFaceHighlightMeshes(geometry, classifyBoxLocalFace);
    faceHighlights.forEach((highlight) => mesh.add(highlight));
    const edges = new THREE.LineSegments(
      createArcadeEdgeGeometry(size[1], size[2], parameters),
      new THREE.LineBasicMaterial({ color: 0xffffff, vertexColors: true, transparent: true, opacity: 0.9 })
    );
    edges.renderOrder = 2;
    mesh.add(edges);
    mesh.name = id;
    mesh.position.fromArray(position);
    mesh.scale.fromArray(size);
    options.sourceGroup.add(mesh);
    boxes.set(id, {
      id,
      kind: "solid",
      solidPattern: "arcade",
      arcade: { ...parameters },
      facadeSource,
      facadeParentId,
      mesh,
      edges,
      faceHighlights,
      size: new THREE.Vector3(...size)
    });
    options.constrainRecord(boxes.get(id)!);
    options.markResultStale();
    options.updateMetrics();
  }

  function addRectangleCutRecord(
    id: string,
    width: number,
    height: number,
    position: THREE.Vector3,
    cutPattern: CutPattern = "door",
    mullionSize?: number,
    facadeSource?: BoxRecord["facadeSource"],
    facadeParentId?: string
  ): void {
    const geometry = createRectangleCutGeometry(cutPattern, width, height, mullionSize);
    const material = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      opacity: 0,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide
    });
    const mesh = new THREE.Mesh(geometry, material);
    const edges = new THREE.LineSegments(
      createRectangleCutEdgeGeometry(cutPattern, width, height, mullionSize),
      new THREE.LineBasicMaterial({ color: 0xffffff, vertexColors: true, transparent: true, opacity: 1 })
    );
    edges.renderOrder = 5;
    mesh.add(edges);
    mesh.name = id;
    mesh.position.copy(position);
    mesh.scale.set(1, width, height);
    mesh.renderOrder = 3;
    options.sourceGroup.add(mesh);
    const record: BoxRecord = {
      id,
      kind: "cut",
      mesh,
      edges,
      faceHighlights: new Map(),
      size: new THREE.Vector3(0, width, height),
      cutPattern,
      mullionSize,
      facadeSource,
      facadeParentId
    };
    boxes.set(id, record);
    options.constrainRecord(record);
    options.markResultStale();
    options.updateMetrics();
  }

  function removeBoxRecord(id: string): void {
    const record = boxes.get(id);
    if (!record) return;
    options.sourceGroup.remove(record.mesh);
    record.mesh.geometry.dispose();
    record.mesh.material.dispose();
    record.edges.geometry.dispose();
    record.edges.material.dispose();
    record.faceHighlights.forEach((highlight) => {
      highlight.geometry.dispose();
      highlight.material.dispose();
    });
    boxes.delete(id);
    selected.delete(id);
    const outline = outlines.get(id);
    if (outline) {
      outline.parent?.remove(outline);
      disposeSelectionEdgeOutline(outline);
    }
    outlines.delete(id);
  }

  function removeStairVisual(moduleId: string): void {
    const visual = stairVisuals.get(moduleId);
    if (!visual) return;
    options.sourceGroup.remove(visual.mesh);
    visual.mesh.geometry.dispose();
    visual.mesh.material.dispose();
    visual.edges.geometry.dispose();
    visual.edges.material.dispose();
    visual.selectionEdges.geometry.dispose();
    visual.selectionEdges.material.dispose();
    visual.faceHighlights.forEach((highlight) => {
      highlight.geometry.dispose();
      highlight.material.dispose();
    });
    stairVisuals.delete(moduleId);
  }

  function rebuildStairModule(module: StairModule): void {
    const wasSelected = module.boxIds.some((id) => selected.has(id));
    for (const id of module.boxIds) removeBoxRecord(id);
    module.boxIds = [];
    const layout = module.profile === "stepped-roof"
      ? layoutSteppedRoof(module)
      : layoutEqualStair(module);
    for (const step of layout) {
      const id = `${module.id}-step-${String(step.stepIndex + 1).padStart(2, "0")}`;
      addBox(
        id,
        [step.size.x, step.size.y, step.size.z],
        [step.position.x, step.position.y, step.position.z],
        { moduleId: module.id, stepIndex: step.stepIndex, skipSnap: true }
      );
      module.boxIds.push(id);
    }
    rebuildStairVisual(module);
    if (wasSelected) {
      selected.clear();
      module.boxIds.forEach((id) => selected.add(id));
      options.setPrimarySelection(module.boxIds[0] ?? null);
    }
    options.updateSelection();
  }

  function applyStairLayout(module: StairModule): void {
    const layout = module.profile === "stepped-roof"
      ? layoutSteppedRoof(module)
      : layoutEqualStair(module);
    layout.forEach((step, index) => {
      const record = boxes.get(module.boxIds[index]!);
      if (!record) return;
      record.stepIndex = step.stepIndex;
      record.size.set(step.size.x, step.size.y, step.size.z);
      record.mesh.scale.copy(record.size);
      record.mesh.position.set(step.position.x, step.position.y, step.position.z);
    });
    ensureStairVisual(module);
  }

  function rebuildStairVisual(module: StairModule): void {
    removeStairVisual(module.id);
    const landingRatio = module.runRise > 0 ? (module.landingLength ?? 0) / module.runRise : 0;
    const baseRatio = module.runRise > 0 ? (module.baseHeight ?? 0) / module.runRise : 0;
    const geometry = module.profile === "stepped-roof"
      ? createSteppedRoofGeometry(module.stepCount, baseRatio)
      : createStairGeometry(module.stepCount, landingRatio, baseRatio);
    const material = new THREE.MeshStandardMaterial({
      color: 0xd8d8d8,
      roughness: 0.82,
      metalness: 0,
      opacity: 0.78,
      transparent: true,
      polygonOffset: true,
      polygonOffsetFactor: 1,
      polygonOffsetUnits: 1
    });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = module.name;
    mesh.userData.selectionId = module.boxIds[0];
    mesh.userData.moduleId = module.id;
    const faceHighlights = createFaceHighlightMeshes(geometry, classifyStairLocalFace);
    faceHighlights.forEach((highlight) => mesh.add(highlight));
    const edgeGeometry = module.profile === "stepped-roof"
      ? createSteppedRoofEdgeGeometry(module.stepCount, baseRatio)
      : createStairEdgeGeometry(module.stepCount, landingRatio, baseRatio);
    const edgePositions = edgeGeometry.getAttribute("position");
    edgeGeometry.setAttribute(
      "color",
      new THREE.Float32BufferAttribute(new Array(edgePositions.count * 3).fill(0), 3)
    );
    const edges = new THREE.LineSegments(
      edgeGeometry,
      new THREE.LineBasicMaterial({ color: 0xffffff, vertexColors: true, transparent: true, opacity: 0.9 })
    );
    edges.renderOrder = 2;
    mesh.add(edges);
    const selectionEdges = new THREE.LineSegments(
      edgeGeometry.clone(),
      new THREE.LineDashedMaterial({
        color: SELECTION_OUTLINE_COLOR,
        dashSize: 0.04,
        gapSize: 0.025,
        depthTest: false,
        linewidth: 1,
        transparent: true,
        opacity: 0.9
      })
    );
    selectionEdges.computeLineDistances();
    selectionEdges.renderOrder = 5;
    addVisibleSelectionEdges(selectionEdges);
    selectionEdges.visible = false;
    mesh.add(selectionEdges);
    const visual = {
      mesh,
      edges,
      selectionEdges,
      faceHighlights,
      profileKey: stairVisualProfileKey(module)
    };
    stairVisuals.set(module.id, visual);
    options.sourceGroup.add(mesh);
    syncStairVisual(module);
    setGeometryEdgeColor(
      edges.geometry,
      null,
      ACTIVE_EDGE_COLOR,
      options.getCopiedSource()?.kind === "stair" && options.getCopiedSource()?.id === module.id
        ? COPIED_EDGE_COLOR
        : RESTING_EDGE_COLOR
    );
    const activeResize = options.getActiveResize();
    if (activeResize?.moduleId === module.id) {
      const activeHighlight = faceHighlights.get(activeResize.highlightKey);
      if (activeHighlight) activeHighlight.visible = true;
    }
  }

  function ensureStairVisual(module: StairModule): void {
    const visual = stairVisuals.get(module.id);
    if (!visual || visual.profileKey !== stairVisualProfileKey(module)) rebuildStairVisual(module);
    else syncStairVisual(module);
  }

  function syncStairVisual(module: StairModule): void {
    const visual = stairVisuals.get(module.id);
    if (!visual) return;
    visual.mesh.position.set(
      module.min.x + module.width / 2,
      module.min.y + (module.profile === "stepped-roof"
        ? module.runRise
        : (module.runRise + (module.landingLength ?? 0)) / 2),
      module.min.z
    );
    visual.mesh.scale.set(module.width, module.runRise, module.runRise);
    visual.mesh.rotation.z = module.orientationQuarterTurns * Math.PI / 2;
    visual.mesh.userData.selectionId = module.boxIds[0];
    visual.mesh.userData.moduleId = module.id;
    visual.mesh.updateMatrixWorld(true);
  }

  function refreshCutVisual(record: BoxRecord): void {
    if (record.kind !== "cut") return;
    const cutPattern = record.cutPattern ?? "door";
    const mullionSize = record.mullionSize ?? 0;
    record.mesh.geometry.dispose();
    record.mesh.geometry = createRectangleCutGeometry(
      cutPattern,
      record.size.y,
      record.size.z,
      mullionSize
    );
    record.edges.geometry.dispose();
    record.edges.geometry = createRectangleCutEdgeGeometry(
      cutPattern,
      record.size.y,
      record.size.z,
      mullionSize
    );
  }

  function refreshArcadeVisual(record: BoxRecord): void {
    if (record.solidPattern !== "arcade" || !record.arcade) return;
    record.faceHighlights.forEach((highlight) => {
      record.mesh.remove(highlight);
      highlight.geometry.dispose();
      highlight.material.dispose();
    });
    record.mesh.geometry.dispose();
    const geometry = createArcadeGeometry(record.size.y, record.size.z, record.arcade);
    record.mesh.geometry = geometry;
    record.faceHighlights = createFaceHighlightMeshes(geometry, classifyBoxLocalFace);
    record.faceHighlights.forEach((highlight) => record.mesh.add(highlight));
    record.edges.geometry.dispose();
    record.edges.geometry = createArcadeEdgeGeometry(record.size.y, record.size.z, record.arcade);
  }

  return {
    addBox,
    addArcadeRecord,
    addRectangleCutRecord,
    applyStairLayout,
    ensureStairVisual,
    rebuildStairModule,
    refreshCutVisual,
    refreshArcadeVisual,
    removeBoxRecord,
    removeStairVisual,
    syncStairVisual
  };
}

export function createArcadeGeometry(
  width: number,
  height: number,
  parameters: ArcadeParameters
): THREE.BufferGeometry {
  const widthScale = Math.max(width, MIN_BOX_SIZE);
  const heightScale = Math.max(height, MIN_BOX_SIZE);
  const loops = layoutArcadeProfileLoops(widthScale, heightScale, parameters, MIN_BOX_SIZE);
  const shape = new THREE.Shape();
  loops.forEach((loop, loopIndex) => {
    const path = loopIndex === 0 ? shape : new THREE.Path();
    loop.points.forEach((point, pointIndex) => {
      const y = point.y / widthScale;
      const z = point.z / heightScale;
      if (pointIndex === 0) path.moveTo(y, z);
      else path.lineTo(y, z);
    });
    path.closePath();
    if (loop.hole && path !== shape) shape.holes.push(path);
  });

  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth: 1,
    steps: 1,
    bevelEnabled: false,
    curveSegments: 24
  });
  geometry.applyMatrix4(new THREE.Matrix4().set(
    0, 0, 1, 0,
    1, 0, 0, 0,
    0, 1, 0, 0,
    0, 0, 0, 1
  ));
  geometry.translate(-0.5, 0, 0);
  geometry.computeVertexNormals();
  return geometry;
}

export function createArcadeEdgeGeometry(
  width: number,
  height: number,
  parameters: ArcadeParameters
): THREE.BufferGeometry {
  const widthScale = Math.max(width, MIN_BOX_SIZE);
  const heightScale = Math.max(height, MIN_BOX_SIZE);
  const loops = layoutArcadeProfileLoops(widthScale, heightScale, parameters, MIN_BOX_SIZE);
  const positions: number[] = [];
  const addSegment = (
    startX: number,
    startY: number,
    startZ: number,
    endX: number,
    endY: number,
    endZ: number
  ) => positions.push(startX, startY, startZ, endX, endY, endZ);

  loops.forEach((loop) => {
    loop.points.forEach((point, index) => {
      const next = loop.points[(index + 1) % loop.points.length]!;
      const y = point.y / widthScale;
      const z = point.z / heightScale;
      const nextY = next.y / widthScale;
      const nextZ = next.z / heightScale;
      addSegment(-0.5, y, z, -0.5, nextY, nextZ);
      addSegment(0.5, y, z, 0.5, nextY, nextZ);

      const previous = loop.points[(index + loop.points.length - 1) % loop.points.length]!;
      const incoming = new THREE.Vector2(point.y - previous.y, point.z - previous.z).normalize();
      const outgoing = new THREE.Vector2(next.y - point.y, next.z - point.z).normalize();
      if (incoming.dot(outgoing) < Math.cos(THREE.MathUtils.degToRad(20))) {
        addSegment(-0.5, y, z, 0.5, y, z);
      }
    });
  });

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  const positionAttribute = geometry.getAttribute("position");
  geometry.setAttribute(
    "color",
    new THREE.Float32BufferAttribute(new Array(positionAttribute.count * 3).fill(0), 3)
  );
  setGeometryEdgeColor(geometry, null);
  return geometry;
}

export function createStairGeometry(
  stepCount: number,
  landingRatio: number,
  baseRatio: number
): THREE.BufferGeometry {
  const profile = normalizedStairProfile(stepCount, landingRatio, baseRatio);
  const shape = new THREE.Shape();
  profile.forEach((point, index) => {
    if (index === 0) shape.moveTo(point.run, point.rise);
    else shape.lineTo(point.run, point.rise);
  });
  shape.closePath();
  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth: 1,
    steps: 1,
    bevelEnabled: false,
    curveSegments: 1
  });
  geometry.applyMatrix4(new THREE.Matrix4().set(
    0, 0, 1, 0,
    1, 0, 0, 0,
    0, 1, 0, 0,
    0, 0, 0, 1
  ));
  geometry.translate(-0.5, -(1 + landingRatio) / 2, 0);
  geometry.computeVertexNormals();
  return geometry;
}

export function createStairEdgeGeometry(
  stepCount: number,
  landingRatio: number,
  baseRatio: number
): THREE.BufferGeometry {
  const positions = normalizedStairEdgeSegments(stepCount, landingRatio, baseRatio)
    .flatMap(({ start, end }) => [
      start.x, start.y, start.z,
      end.x, end.y, end.z
    ]);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  return geometry;
}

export function createSteppedRoofGeometry(stepCount: number, baseRatio = 0): THREE.BufferGeometry {
  return createRoofGeometry(normalizedSteppedRoofProfile(stepCount, baseRatio));
}

function createRoofGeometry(profile: Array<{ run: number; rise: number }>): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  profile.forEach((point, index) => {
    if (index === 0) shape.moveTo(point.run, point.rise);
    else shape.lineTo(point.run, point.rise);
  });
  shape.closePath();
  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth: 1,
    steps: 1,
    bevelEnabled: false,
    curveSegments: 1
  });
  geometry.applyMatrix4(new THREE.Matrix4().set(
    0, 0, 1, 0,
    1, 0, 0, 0,
    0, 1, 0, 0,
    0, 0, 0, 1
  ));
  geometry.translate(-0.5, -1, 0);
  geometry.computeVertexNormals();
  return geometry;
}

export function createSteppedRoofEdgeGeometry(stepCount: number, baseRatio = 0): THREE.BufferGeometry {
  return createRoofEdgeGeometry(normalizedSteppedRoofEdgeSegments(stepCount, baseRatio));
}

function createRoofEdgeGeometry(segments: Array<{ start: { x: number; y: number; z: number }; end: { x: number; y: number; z: number } }>): THREE.BufferGeometry {
  const positions = segments.flatMap(({ start, end }) => [
    start.x, start.y, start.z,
    end.x, end.y, end.z
  ]);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  return geometry;
}

function stairVisualProfileKey(module: StairModuleState): string {
  const landingRatio = module.runRise > 0 ? (module.landingLength ?? 0) / module.runRise : 0;
  const baseRatio = module.runRise > 0 ? (module.baseHeight ?? 0) / module.runRise : 0;
  return `${module.profile ?? "stair"}:${clampStepCount(module.stepCount)}:${landingRatio.toFixed(8)}:${baseRatio.toFixed(8)}`;
}

export function createBoxEdgeGeometry(): THREE.BufferGeometry {
  const positions: number[] = [];
  for (const directionAxis of AXIS_NAMES) {
    const fixedAxes = AXIS_NAMES.filter((axis) => axis !== directionAxis);
    for (const firstSign of [-1, 1] as const) {
      for (const secondSign of [-1, 1] as const) {
        const start = new THREE.Vector3();
        const end = new THREE.Vector3();
        start[directionAxis] = -0.5;
        end[directionAxis] = 0.5;
        start[fixedAxes[0]!] = firstSign * 0.5;
        end[fixedAxes[0]!] = firstSign * 0.5;
        start[fixedAxes[1]!] = secondSign * 0.5;
        end[fixedAxes[1]!] = secondSign * 0.5;
        positions.push(...start.toArray(), ...end.toArray());
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("color", new THREE.Float32BufferAttribute(new Array(positions.length).fill(0), 3));
  setGeometryEdgeColor(geometry, null);
  return geometry;
}

export function minimumResizeDimension(record: BoxRecord, axis: AxisName): number {
  if (record.solidPattern === "arcade" && record.arcade && axis === "y") {
    return minimumArcadeWidth(record.arcade.archCount, record.arcade.pierThickness, MIN_BOX_SIZE);
  }
  if (record.solidPattern === "arcade" && record.arcade && axis === "z") {
    return record.arcade.pierThickness + MIN_BOX_SIZE +
      (arcadeHasTopSupport(record.arcade.supports) ? record.arcade.topSupportHeight : 0) +
      (arcadeHasBottomSupport(record.arcade.supports) ? record.arcade.bottomSupportHeight : 0);
  }
  if (
    record.kind === "cut" &&
    record.cutPattern === "window-four-pane" &&
    (axis === "y" || axis === "z")
  ) {
    return (record.mullionSize ?? MIN_BOX_SIZE) + MIN_BOX_SIZE * 2;
  }
  return MIN_BOX_SIZE;
}

export function createRectangleCutGeometry(
  cutPattern: CutPattern = "door",
  width = 1,
  height = 1,
  mullionSize = 0
): THREE.BufferGeometry {
  if (cutPattern === "arch") {
    const outline = layoutArchOutline(width, height);
    const shape = new THREE.Shape();
    outline.forEach((point, index) => {
      const y = point.y / Math.max(width, MIN_BOX_SIZE);
      const z = point.z / Math.max(height, MIN_BOX_SIZE);
      if (index === 0) shape.moveTo(y, z);
      else shape.lineTo(y, z);
    });
    shape.closePath();
    const geometry = new THREE.ShapeGeometry(shape);
    geometry.applyMatrix4(new THREE.Matrix4().set(
      0, 0, 1, 0,
      1, 0, 0, 0,
      0, 1, 0, 0,
      0, 0, 0, 1
    ));
    geometry.computeVertexNormals();
    return geometry;
  }
  const geometry = new THREE.BufferGeometry();
  const positions: number[] = [];
  const addRectangle = (minY: number, maxY: number, minZ: number, maxZ: number) => {
    positions.push(
      0, minY, minZ,
      0, maxY, minZ,
      0, maxY, maxZ,
      0, minY, minZ,
      0, maxY, maxZ,
      0, minY, maxZ
    );
  };
  if (cutPattern === "window-four-pane") {
    const gapY = THREE.MathUtils.clamp(mullionSize / Math.max(width, MIN_BOX_SIZE), 0, 0.98);
    const gapZ = THREE.MathUtils.clamp(mullionSize / Math.max(height, MIN_BOX_SIZE), 0, 0.98);
    const halfGapY = gapY / 2;
    const halfGapZ = gapZ / 2;
    addRectangle(-0.5, -halfGapY, -0.5, -halfGapZ);
    addRectangle(halfGapY, 0.5, -0.5, -halfGapZ);
    addRectangle(-0.5, -halfGapY, halfGapZ, 0.5);
    addRectangle(halfGapY, 0.5, halfGapZ, 0.5);
  } else {
    addRectangle(-0.5, 0.5, -0.5, 0.5);
  }
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.computeVertexNormals();
  return geometry;
}

export function createRectangleCutEdgeGeometry(
  cutPattern: CutPattern = "door",
  width = 1,
  height = 1,
  mullionSize = 0
): THREE.BufferGeometry {
  const geometry = new THREE.BufferGeometry();
  if (cutPattern === "arch") {
    const curve = layoutArchCurve(width, height);
    const widthScale = Math.max(width, MIN_BOX_SIZE);
    const heightScale = Math.max(height, MIN_BOX_SIZE);
    const springZ = curve[0]?.z ?? height / 2;
    const positions = [
      0, -0.5, -0.5, 0, -0.5, springZ / heightScale,
      0, 0.5, -0.5, 0, 0.5, springZ / heightScale,
      0, -0.5, -0.5, 0, 0.5, -0.5
    ];
    for (let index = 0; index < curve.length - 1; index += 1) {
      const start = curve[index]!;
      const end = curve[index + 1]!;
      positions.push(
        0, start.y / widthScale, start.z / heightScale,
        0, end.y / widthScale, end.z / heightScale
      );
    }
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute("color", new THREE.Float32BufferAttribute(new Array(positions.length).fill(0), 3));
    setGeometryEdgeColor(geometry, null);
    return geometry;
  }
  const positions = [
    0, -0.5, -0.5, 0, -0.5, 0.5,
    0, 0.5, -0.5, 0, 0.5, 0.5,
    0, -0.5, -0.5, 0, 0.5, -0.5,
    0, -0.5, 0.5, 0, 0.5, 0.5
  ];
  if (cutPattern === "window-four-pane") {
    const halfGapY = THREE.MathUtils.clamp(mullionSize / Math.max(width, MIN_BOX_SIZE), 0, 0.98) / 2;
    const halfGapZ = THREE.MathUtils.clamp(mullionSize / Math.max(height, MIN_BOX_SIZE), 0, 0.98) / 2;
    positions.push(
      0, -halfGapY, -0.5, 0, -halfGapY, 0.5,
      0, halfGapY, -0.5, 0, halfGapY, 0.5,
      0, -0.5, -halfGapZ, 0, 0.5, -halfGapZ,
      0, -0.5, halfGapZ, 0, 0.5, halfGapZ
    );
  }
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("color", new THREE.Float32BufferAttribute(new Array(positions.length).fill(0), 3));
  setGeometryEdgeColor(geometry, null);
  return geometry;
}

export function dominantAxis(vector: THREE.Vector3): AxisName {
  return AXIS_NAMES.reduce((largest, candidate) =>
    Math.abs(vector[candidate]) > Math.abs(vector[largest]) ? candidate : largest
  );
}

export function classifyBoxLocalFace(normal: THREE.Vector3): string {
  const axis = dominantAxis(normal);
  return `${axis}:${normal[axis] >= 0 ? 1 : -1}`;
}

export function classifyStairLocalFace(normal: THREE.Vector3): string {
  const axis = dominantAxis(normal);
  if (axis === "x") return normal.x >= 0 ? "side:1" : "side:-1";
  if (axis === "z") return normal.z >= 0 ? "treads" : "bottom";
  return normal.y >= 0 ? "back" : "risers";
}

export function createFaceHighlightMeshes(
  source: THREE.BufferGeometry,
  classify: (normal: THREE.Vector3) => string
): Map<string, THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>> {
  const position = source.getAttribute("position") as THREE.BufferAttribute;
  const index = source.getIndex();
  const triangleCount = (index?.count ?? position.count) / 3;
  const positionsByRole = new Map<string, number[]>();
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();
  const normal = new THREE.Vector3();
  for (let triangle = 0; triangle < triangleCount; triangle += 1) {
    const first = index ? index.getX(triangle * 3) : triangle * 3;
    const second = index ? index.getX(triangle * 3 + 1) : triangle * 3 + 1;
    const third = index ? index.getX(triangle * 3 + 2) : triangle * 3 + 2;
    a.fromBufferAttribute(position, first);
    b.fromBufferAttribute(position, second);
    c.fromBufferAttribute(position, third);
    normal.subVectors(b, a).cross(c.clone().sub(a)).normalize();
    const role = classify(normal);
    const target = positionsByRole.get(role) ?? [];
    target.push(...a.toArray(), ...b.toArray(), ...c.toArray());
    positionsByRole.set(role, target);
  }
  const highlights = new Map<string, THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>>();
  positionsByRole.forEach((positions, role) => {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    const material = new THREE.MeshBasicMaterial({
      color: ACTIVE_FACE_COLOR,
      transparent: true,
      opacity: 0.38,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
      side: THREE.FrontSide
    });
    const highlight = new THREE.Mesh(geometry, material);
    highlight.name = `face-highlight:${role}`;
    highlight.visible = false;
    highlight.renderOrder = 4;
    highlights.set(role, highlight);
  });
  return highlights;
}

export function setGeometryEdgeColor(
  geometry: THREE.BufferGeometry,
  activeSegments: ReadonlySet<number> | null,
  activeHex = ACTIVE_EDGE_COLOR,
  restingHex = RESTING_EDGE_COLOR
): void {
  const colors = geometry.getAttribute("color") as THREE.BufferAttribute;
  const resting = new THREE.Color(restingHex);
  const active = new THREE.Color(activeHex);
  for (let segment = 0; segment < colors.count / 2; segment += 1) {
    const color = activeSegments?.has(segment) ? active : resting;
    colors.setXYZ(segment * 2, color.r, color.g, color.b);
    colors.setXYZ(segment * 2 + 1, color.r, color.g, color.b);
  }
  colors.needsUpdate = true;
}
