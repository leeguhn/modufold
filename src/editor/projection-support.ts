import * as THREE from "three";
import { RESTING_EDGE_COLOR, SELECTION_OUTLINE_COLOR } from "./editor-constants.ts";
import type { BoxRecord, EditorModel } from "./editor-state.ts";
import type { AuthoringFrame } from "./host-sheet.ts";
import { classifyBoxLocalFace, createFaceHighlightMeshes } from "./module-scene.ts";
import {
  addVisibleSelectionEdges,
  disposeSelectionEdgeOutline,
  setSelectionEdgeColor,
  setSelectionEdgeWidth
} from "./selection-edge-visual.ts";

interface CompletedVisual {
  edges: THREE.LineSegments<THREE.EdgesGeometry, THREE.LineDashedMaterial>;
  key: string;
  mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
}

interface SelectionVisual {
  edges: THREE.LineSegments<THREE.EdgesGeometry, THREE.LineDashedMaterial>;
  key: string;
}

interface InteractionVisual {
  highlights: Map<string, THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>>;
  key: string;
  mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  sourceId: string;
}

export interface ProjectionSupportFaceHit {
  highlightKey: string;
  sourceId: string;
  worldNormal: THREE.Vector3;
  worldPoint: THREE.Vector3;
}

export interface CompletedSurfacePayload {
  selectionEdgePositions: number[];
  surfaceIndices?: number[];
  surfacePositions: number[];
}

interface SourceVisibility {
  edges: boolean;
  material: boolean;
}

const COORDINATE_EPSILON = 1e-6;

export interface ProjectionSupportView {
  hitTest(raycaster: THREE.Raycaster): ProjectionSupportFaceHit | null;
  setSelectionColor(color: THREE.ColorRepresentation): void;
  setSelectionWidth(lineWidth: number): void;
  setTransformPreviewActive(active: boolean): void;
  setHoveredFace(sourceId: string | null, highlightKey?: string): void;
  sync(model: EditorModel, frame: AuthoringFrame | null): void;
}

export function completedSurfacePayload(
  geometry: THREE.BufferGeometry,
  frame: Pick<AuthoringFrame, "baseX" | "baseZ" | "centerY">,
  scale: number
): CompletedSurfacePayload | null {
  const positions = geometry.getAttribute("position");
  if (!positions || positions.count === 0) return null;

  const transformPositions = (attribute: THREE.BufferAttribute | THREE.InterleavedBufferAttribute): number[] => {
    const transformed: number[] = [];
    for (let index = 0; index < attribute.count; index += 1) {
      transformed.push(
        (attribute.getX(index) - frame.baseX) * scale,
        (attribute.getY(index) - frame.centerY) * scale,
        (attribute.getZ(index) - frame.baseZ) * scale
      );
    }
    return transformed;
  };

  const edgeGeometry = new THREE.EdgesGeometry(geometry, 1);
  const edgePositions = edgeGeometry.getAttribute("position");
  const selectionEdgePositions = edgePositions ? transformPositions(edgePositions) : [];
  edgeGeometry.dispose();

  const geometryIndex = geometry.getIndex();
  return {
    selectionEdgePositions,
    surfaceIndices: geometryIndex ? Array.from(geometryIndex.array, Number) : undefined,
    surfacePositions: transformPositions(positions)
  };
}

export function createProjectionSupportView(group: THREE.Group): ProjectionSupportView {
  let visual: CompletedVisual | null = null;
  let transformPreviewActive = false;
  const interactionVisuals = new Map<string, InteractionVisual>();
  const selectionVisuals = new Map<string, SelectionVisual>();
  const sourceVisibility = new Map<string, SourceVisibility>();

  function removeVisual(): void {
    if (!visual) return;
    group.remove(visual.mesh);
    visual.mesh.geometry.dispose();
    visual.mesh.material.dispose();
    disposeSelectionEdgeOutline(visual.edges);
    visual = null;
  }

  function removeSelectionVisual(id: string): void {
    const selectedVisual = selectionVisuals.get(id);
    if (!selectedVisual) return;
    group.remove(selectedVisual.edges);
    disposeSelectionEdgeOutline(selectedVisual.edges);
    selectionVisuals.delete(id);
  }

  function removeInteractionVisual(id: string): void {
    const interaction = interactionVisuals.get(id);
    if (!interaction) return;
    group.remove(interaction.mesh);
    interaction.mesh.traverse((object) => {
      if (!(object instanceof THREE.Mesh)) return;
      object.geometry.dispose();
      const materials = Array.isArray(object.material) ? object.material : [object.material];
      materials.forEach((material) => material.dispose());
    });
    interactionVisuals.delete(id);
  }

  function clearInteractionHighlights(): void {
    interactionVisuals.forEach((interaction) => {
      interaction.highlights.forEach((highlight) => { highlight.visible = false; });
    });
  }

  function syncInteractionVisuals(model: EditorModel, frame: AuthoringFrame): void {
    const groups = semanticSolidGroups(model);
    const activeIds = new Set(groups.keys());
    for (const id of Array.from(interactionVisuals.keys())) {
      if (!activeIds.has(id)) removeInteractionVisual(id);
    }
    for (const [id, records] of groups) {
      const key = completedVisualKey(records, frame);
      if (interactionVisuals.get(id)?.key === key) continue;
      removeInteractionVisual(id);
      const geometry = completedGeometry(records, frame);
      if (geometryPositionCount(geometry) === 0) {
        geometry.dispose();
        continue;
      }
      const material = new THREE.MeshBasicMaterial({
        colorWrite: false,
        depthWrite: false,
        opacity: 0,
        side: THREE.DoubleSide,
        transparent: true
      });
      const mesh = new THREE.Mesh(geometry, material);
      const sourceId = records[0]!.id;
      mesh.name = `completed-interaction:${id}`;
      mesh.userData.sourceId = sourceId;
      const highlights = createFaceHighlightMeshes(geometry, classifyBoxLocalFace);
      highlights.forEach((highlight) => {
        highlight.material.depthTest = false;
        mesh.add(highlight);
      });
      group.add(mesh);
      interactionVisuals.set(id, { highlights, key, mesh, sourceId });
    }
  }

  function syncSelectionVisuals(model: EditorModel, frame: AuthoringFrame): void {
    const groups = selectedSolidGroups(model);
    const activeIds = new Set(groups.keys());
    for (const id of Array.from(selectionVisuals.keys())) {
      if (!activeIds.has(id)) removeSelectionVisual(id);
    }
    for (const [id, records] of groups) {
      const key = completedVisualKey(records, frame);
      let selectedVisual = selectionVisuals.get(id);
      if (selectedVisual?.key !== key) {
        removeSelectionVisual(id);
        const bounds = records.map((record) => {
          record.mesh.updateWorldMatrix(true, false);
          return new THREE.Box3().setFromObject(record.mesh);
        });
        const completedGeometry = createCompletedBoxUnionGeometry(bounds, frame.baseX, frame.baseZ);
        const edgeGeometry = new THREE.EdgesGeometry(completedGeometry, 1);
        completedGeometry.dispose();
        const edges = new THREE.LineSegments(
          edgeGeometry,
          new THREE.LineDashedMaterial({
            color: SELECTION_OUTLINE_COLOR,
            dashSize: 8,
            gapSize: 5,
            depthTest: false,
            opacity: 0.95,
            transparent: true
          })
        );
        edges.computeLineDistances();
        edges.name = `completed-selection:${id}`;
        edges.renderOrder = 7;
        addVisibleSelectionEdges(edges);
        group.add(edges);
        selectedVisual = { edges, key };
        selectionVisuals.set(id, selectedVisual);
      }
      selectedVisual.edges.visible = true;
    }
  }

  function restoreSourceVisuals(model: EditorModel): void {
    for (const record of model.boxes.values()) {
      const saved = sourceVisibility.get(record.id);
      if (!saved) continue;
      record.mesh.material.visible = saved.material;
      record.edges.visible = saved.edges;
    }
    for (const [moduleId, moduleVisual] of model.stairVisuals) {
      const saved = sourceVisibility.get(`stair:${moduleId}`);
      if (!saved) continue;
      moduleVisual.mesh.material.visible = saved.material;
      moduleVisual.edges.visible = saved.edges;
    }
    sourceVisibility.clear();
  }

  function hideSupersededSourceVisuals(model: EditorModel, includedIds: Set<string>): void {
    for (const record of model.boxes.values()) {
      if (!includedIds.has(record.id)) continue;
      if (!sourceVisibility.has(record.id)) {
        sourceVisibility.set(record.id, {
          material: record.mesh.material.visible,
          edges: record.edges.visible
        });
      }
      record.mesh.material.visible = false;
      record.edges.visible = false;
      const outline = model.outlines.get(record.id);
      if (outline) outline.visible = false;
    }
    for (const [moduleId, moduleVisual] of model.stairVisuals) {
      const module = model.stairModules.get(moduleId);
      if (!module || !module.boxIds.some((id) => includedIds.has(id))) continue;
      const key = `stair:${moduleId}`;
      if (!sourceVisibility.has(key)) {
        sourceVisibility.set(key, {
          material: moduleVisual.mesh.material.visible,
          edges: moduleVisual.edges.visible
        });
      }
      moduleVisual.mesh.material.visible = false;
      moduleVisual.edges.visible = false;
      moduleVisual.selectionEdges.visible = false;
    }
  }

  return {
    hitTest(raycaster): ProjectionSupportFaceHit | null {
      const hit = raycaster.intersectObjects(
        Array.from(interactionVisuals.values(), (interaction) => interaction.mesh),
        false
      )[0];
      if (!hit?.face) return null;
      const sourceId = String(hit.object.userData.sourceId ?? "");
      if (!sourceId) return null;
      const worldNormal = hit.face.normal.clone().transformDirection(hit.object.matrixWorld);
      return {
        highlightKey: classifyBoxLocalFace(hit.face.normal),
        sourceId,
        worldNormal,
        worldPoint: hit.point.clone()
      };
    },

    setSelectionColor(color): void {
      selectionVisuals.forEach((selectedVisual) => setSelectionEdgeColor(selectedVisual.edges, color));
    },

    setSelectionWidth(lineWidth): void {
      selectionVisuals.forEach((selectedVisual) => setSelectionEdgeWidth(selectedVisual.edges, lineWidth));
    },

    setTransformPreviewActive(active): void {
      transformPreviewActive = active;
    },

    setHoveredFace(sourceId, highlightKey): void {
      clearInteractionHighlights();
      if (!sourceId || !highlightKey) return;
      const interaction = Array.from(interactionVisuals.values())
        .find((candidate) => candidate.sourceId === sourceId);
      const highlight = interaction?.highlights.get(highlightKey);
      if (highlight) highlight.visible = true;
    },

    sync(model: EditorModel, frame: AuthoringFrame | null): void {
      if (!frame) {
        removeVisual();
        for (const id of Array.from(selectionVisuals.keys())) removeSelectionVisual(id);
        for (const id of Array.from(interactionVisuals.keys())) removeInteractionVisual(id);
        restoreSourceVisuals(model);
        return;
      }

      const records = Array.from(model.boxes.values()).filter((record) =>
        record.kind === "solid" && record.solidPattern !== "arcade"
      );
      const includedIds = new Set(records.map((record) => record.id));
      hideSupersededSourceVisuals(model, includedIds);
      restoreNoLongerIncludedRecords(model, includedIds, sourceVisibility);
      syncInteractionVisuals(model, frame);
      syncSelectionVisuals(model, frame);

      const key = completedVisualKey(records, frame);
      if (visual?.key === key || transformPreviewActive) return;
      removeVisual();
      const sourceBounds = records.map((record) => {
        record.mesh.updateWorldMatrix(true, false);
        return new THREE.Box3().setFromObject(record.mesh);
      });
      const geometry = createCompletedBoxUnionGeometry(sourceBounds, frame.baseX, frame.baseZ);
      if (geometryPositionCount(geometry) === 0) {
        geometry.dispose();
        return;
      }

      const material = new THREE.MeshStandardMaterial({
        color: 0xd8d8d8,
        roughness: 0.82,
        metalness: 0,
        flatShading: true,
        polygonOffset: true,
        polygonOffsetFactor: 1,
        polygonOffsetUnits: 1
      });
      const mesh = new THREE.Mesh(geometry, material);
      mesh.name = "completed-authoring-solid";
      mesh.raycast = () => undefined;
      const edges = new THREE.LineSegments(
        new THREE.EdgesGeometry(geometry, 1),
        new THREE.LineDashedMaterial({
          color: RESTING_EDGE_COLOR,
          dashSize: 8,
          gapSize: 5,
          depthTest: false
        })
      );
      edges.computeLineDistances();
      edges.name = "completed-authoring-edges";
      edges.renderOrder = 2;
      edges.raycast = () => undefined;
      addVisibleSelectionEdges(edges, 1);
      mesh.add(edges);
      group.add(mesh);
      visual = { edges, key, mesh };
    }
  };
}

function geometryPositionCount(geometry: THREE.BufferGeometry): number {
  return geometry.getAttribute("position")?.count ?? 0;
}

function semanticSolidGroups(model: EditorModel): Map<string, BoxRecord[]> {
  const groups = new Map<string, BoxRecord[]>();
  for (const record of model.boxes.values()) {
    if (record.kind !== "solid" || record.solidPattern === "arcade") continue;
    const groupId = record.moduleId ? `module:${record.moduleId}` : record.id;
    if (groups.has(groupId)) continue;
    if (!record.moduleId) {
      groups.set(groupId, [record]);
      continue;
    }
    const module = model.stairModules.get(record.moduleId);
    const records = module?.boxIds
      .map((boxId) => model.boxes.get(boxId))
      .filter((box): box is BoxRecord => box?.kind === "solid" && box.solidPattern !== "arcade") ?? [];
    if (records.length > 0) groups.set(groupId, records);
  }
  return groups;
}

function selectedSolidGroups(model: EditorModel): Map<string, BoxRecord[]> {
  const allGroups = semanticSolidGroups(model);
  const groups = new Map<string, BoxRecord[]>();
  for (const id of model.selected) {
    const record = model.boxes.get(id);
    if (!record || record.kind !== "solid" || record.solidPattern === "arcade") continue;
    const groupId = record.moduleId ? `module:${record.moduleId}` : record.id;
    if (groups.has(groupId)) continue;
    const records = allGroups.get(groupId);
    if (records) groups.set(groupId, records);
  }
  return groups;
}

function completedGeometry(records: BoxRecord[], frame: AuthoringFrame): THREE.BufferGeometry {
  const bounds = records.map((record) => {
    record.mesh.updateWorldMatrix(true, false);
    return new THREE.Box3().setFromObject(record.mesh);
  });
  return createCompletedBoxUnionGeometry(bounds, frame.baseX, frame.baseZ);
}

export function createCompletedBoxUnionGeometry(
  sourceBounds: THREE.Box3[],
  baseX: number,
  baseZ: number
): THREE.BufferGeometry {
  const completedBounds = sourceBounds
    .filter((bounds) => !bounds.isEmpty())
    .map((bounds) => new THREE.Box3(
      new THREE.Vector3(Math.min(baseX, bounds.min.x), bounds.min.y, Math.min(baseZ, bounds.min.z)),
      bounds.max.clone()
    ))
    .filter((bounds) =>
      bounds.max.x - bounds.min.x > COORDINATE_EPSILON
      && bounds.max.y - bounds.min.y > COORDINATE_EPSILON
      && bounds.max.z - bounds.min.z > COORDINATE_EPSILON
    );
  if (completedBounds.length === 0) return new THREE.BufferGeometry();

  const xs = uniqueCoordinates(completedBounds.flatMap((bounds) => [bounds.min.x, bounds.max.x]));
  const ys = uniqueCoordinates(completedBounds.flatMap((bounds) => [bounds.min.y, bounds.max.y]));
  const zs = uniqueCoordinates(completedBounds.flatMap((bounds) => [bounds.min.z, bounds.max.z]));
  const occupied = new Set<string>();
  for (const bounds of completedBounds) {
    const minX = coordinateIndex(xs, bounds.min.x);
    const maxX = coordinateIndex(xs, bounds.max.x);
    const minY = coordinateIndex(ys, bounds.min.y);
    const maxY = coordinateIndex(ys, bounds.max.y);
    const minZ = coordinateIndex(zs, bounds.min.z);
    const maxZ = coordinateIndex(zs, bounds.max.z);
    for (let ix = minX; ix < maxX; ix += 1) {
      for (let iy = minY; iy < maxY; iy += 1) {
        for (let iz = minZ; iz < maxZ; iz += 1) occupied.add(cellKey(ix, iy, iz));
      }
    }
  }

  const positions: number[] = [];
  const indices: number[] = [];
  const vertexIndices = new Map<string, number>();
  const vertex = (x: number, y: number, z: number): number => {
    const key = `${x}:${y}:${z}`;
    const existing = vertexIndices.get(key);
    if (existing !== undefined) return existing;
    const index = positions.length / 3;
    positions.push(x, y, z);
    vertexIndices.set(key, index);
    return index;
  };
  const face = (points: Array<[number, number, number]>): void => {
    const [a, b, c, d] = points.map(([x, y, z]) => vertex(x, y, z));
    indices.push(a!, b!, c!, a!, c!, d!);
  };

  for (const key of occupied) {
    const [ix, iy, iz] = key.split(":").map(Number) as [number, number, number];
    const x0 = xs[ix]!;
    const x1 = xs[ix + 1]!;
    const y0 = ys[iy]!;
    const y1 = ys[iy + 1]!;
    const z0 = zs[iz]!;
    const z1 = zs[iz + 1]!;
    if (!occupied.has(cellKey(ix - 1, iy, iz))) face([
      [x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]
    ]);
    if (!occupied.has(cellKey(ix + 1, iy, iz))) face([
      [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [x1, y0, z1]
    ]);
    if (!occupied.has(cellKey(ix, iy - 1, iz))) face([
      [x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]
    ]);
    if (!occupied.has(cellKey(ix, iy + 1, iz))) face([
      [x0, y1, z0], [x0, y1, z1], [x1, y1, z1], [x1, y1, z0]
    ]);
    if (!occupied.has(cellKey(ix, iy, iz - 1))) face([
      [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [x1, y0, z0]
    ]);
    if (!occupied.has(cellKey(ix, iy, iz + 1))) face([
      [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]
    ]);
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

function completedVisualKey(records: BoxRecord[], frame: AuthoringFrame): string {
  return [
    frame.baseX,
    frame.baseZ,
    ...records.flatMap((record) => {
      record.mesh.updateWorldMatrix(true, false);
      return [record.id, record.mesh.geometry.uuid, ...record.mesh.matrixWorld.elements];
    })
  ].join(":");
}

function restoreNoLongerIncludedRecords(
  model: EditorModel,
  includedIds: Set<string>,
  visibility: Map<string, SourceVisibility>
): void {
  for (const [id, saved] of Array.from(visibility.entries())) {
    if (id.startsWith("stair:") || includedIds.has(id)) continue;
    const record = model.boxes.get(id);
    if (record) {
      record.mesh.material.visible = saved.material;
      record.edges.visible = saved.edges;
    }
    visibility.delete(id);
  }
}

function uniqueCoordinates(values: number[]): number[] {
  const sorted = [...values].sort((a, b) => a - b);
  const unique: number[] = [];
  for (const value of sorted) {
    if (unique.length === 0 || Math.abs(value - unique[unique.length - 1]!) > COORDINATE_EPSILON) {
      unique.push(value);
    }
  }
  return unique;
}

function coordinateIndex(coordinates: number[], value: number): number {
  const index = coordinates.findIndex((candidate) => Math.abs(candidate - value) <= COORDINATE_EPSILON);
  if (index < 0) throw new Error(`Missing completed-solid coordinate ${value}.`);
  return index;
}

function cellKey(ix: number, iy: number, iz: number): string {
  return `${ix}:${iy}:${iz}`;
}
