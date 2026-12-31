import * as THREE from "three";
import type { ArcadeParameters } from "./arcade-module.ts";
import type { CutPattern } from "./editor-state.ts";
import type { Vector3Tuple } from "./protocol.ts";
import { ACTIVE_FACE_COLOR, CUT_FACE_COLOR, SELECTION_OUTLINE_COLOR } from "./editor-constants.ts";
import {
  classifyBoxLocalFace,
  classifyStairLocalFace,
  createArcadeEdgeGeometry,
  createArcadeGeometry,
  createFaceHighlightMeshes,
  createRectangleCutEdgeGeometry,
  createRectangleCutGeometry,
  createSteppedRoofEdgeGeometry,
  createSteppedRoofGeometry,
  createStairEdgeGeometry,
  createStairGeometry
} from "./module-scene.ts";
import {
  addVisibleSelectionEdges,
  disposeSelectionEdgeOutline,
  setSelectionEdgeColor,
  setSelectionEdgeWidth
} from "./selection-edge-visual.ts";

export type KirigamiProxyProfile =
  | { kind: "box" }
  | {
      kind: "arcade";
      width: number;
      height: number;
      parameters: ArcadeParameters;
    }
  | {
      kind: "stair";
      stepCount: number;
      landingRatio: number;
      baseRatio: number;
    }
  | {
      kind: "stepped-roof";
      stepCount: number;
      baseRatio: number;
    }
  | {
      kind: "cut";
      cutPattern: CutPattern;
      width: number;
      height: number;
      mullionSize?: number;
    };

export interface KirigamiProxyTransform {
  id: string;
  position: Vector3Tuple;
  profile: KirigamiProxyProfile;
  quaternion: [number, number, number, number];
  selectionEdgePositions?: number[];
  surfaceIndices?: number[];
  surfacePositions?: number[];
  size: Vector3Tuple;
}

export interface KirigamiProxyFaceHit {
  highlightKey: string;
  localNormal: THREE.Vector3;
  sourceId: string;
  worldNormal: THREE.Vector3;
  worldPoint: THREE.Vector3;
}

export interface KirigamiInteractionView {
  clear(): void;
  hitTest(raycaster: THREE.Raycaster): KirigamiProxyFaceHit | null;
  setSelectionColor(color: THREE.ColorRepresentation): void;
  setSelectionWidth(lineWidth: number): void;
  setHoveredFace(sourceId: string | null, highlightKey?: string, edgeSegments?: number[]): void;
  setSelectedSourceIds(sourceIds: readonly string[]): void;
  sourceIdAtRaycaster(raycaster: THREE.Raycaster): string | null;
  sync(transforms: KirigamiProxyTransform[]): void;
  worldPoint(sourceId: string, localPoint: THREE.Vector3): THREE.Vector3 | null;
}

interface ProxyVisual {
  edgeHighlight: THREE.LineSegments<THREE.BufferGeometry, THREE.LineBasicMaterial>;
  highlights: Map<string, THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>>;
  mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  outline: THREE.LineSegments<THREE.BufferGeometry, THREE.LineDashedMaterial>;
  profileKey: string;
  profileKind: KirigamiProxyProfile["kind"];
  usesCompletedSurface: boolean;
}

export function toKirigamiProxyTransform(
  id: string,
  size: THREE.Vector3,
  position: THREE.Vector3,
  quaternion: THREE.Quaternion,
  frame: { baseX: number; baseZ: number; centerY: number },
  inputScale: number,
  profile: KirigamiProxyProfile = { kind: "box" }
): KirigamiProxyTransform {
  return {
    id,
    position: [
      (position.x - frame.baseX) * inputScale,
      (position.y - frame.centerY) * inputScale,
      (position.z - frame.baseZ) * inputScale
    ],
    profile,
    quaternion: [quaternion.x, quaternion.y, quaternion.z, quaternion.w],
    size: [size.x * inputScale, size.y * inputScale, size.z * inputScale]
  };
}

export function toCompletedKirigamiProxyMatrix(
  size: THREE.Vector3,
  position: THREE.Vector3,
  quaternion: THREE.Quaternion,
  frame: { baseX: number; baseZ: number; centerY: number },
  inputScale: number
): THREE.Matrix4 {
  const sourceMatrix = new THREE.Matrix4().compose(
    position,
    quaternion,
    size
  );
  const sourceBounds = new THREE.Box3(
    new THREE.Vector3(-0.5, -0.5, -0.5),
    new THREE.Vector3(0.5, 0.5, 0.5)
  ).applyMatrix4(sourceMatrix);
  const completedMin = new THREE.Vector3(
    Math.min(frame.baseX, sourceBounds.min.x),
    sourceBounds.min.y,
    Math.min(frame.baseZ, sourceBounds.min.z)
  );
  const completedMax = sourceBounds.max.clone();
  const completedCenter = completedMin.clone().add(completedMax).multiplyScalar(0.5);
  const completedSize = completedMax.clone().sub(completedMin);
  return new THREE.Matrix4().compose(
    new THREE.Vector3(
      (completedCenter.x - frame.baseX) * inputScale,
      (completedCenter.y - frame.centerY) * inputScale,
      (completedCenter.z - frame.baseZ) * inputScale
    ),
    new THREE.Quaternion(),
    completedSize.multiplyScalar(inputScale)
  );
}

function proxyProfileKey(profile: KirigamiProxyProfile): string {
  return JSON.stringify(profile);
}

function proxyVisualKey(transform: KirigamiProxyTransform): string {
  return [
    proxyProfileKey(transform.profile),
    transform.selectionEdgePositions?.join(",") ?? "default-edges",
    transform.surfacePositions?.join(",") ?? "default-surface",
    transform.surfaceIndices?.join(",") ?? "default-indices"
  ].join(":");
}

function proxyGeometries(
  profile: KirigamiProxyProfile,
  surfacePositions?: number[],
  surfaceIndices?: number[]
): {
  edgeGeometry: THREE.BufferGeometry;
  geometry: THREE.BufferGeometry;
} {
  if (surfacePositions) {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(surfacePositions, 3));
    if (surfaceIndices) geometry.setIndex(surfaceIndices);
    geometry.computeVertexNormals();
    return { edgeGeometry: new THREE.EdgesGeometry(geometry, 1), geometry };
  }
  if (profile.kind === "stair") {
    return {
      edgeGeometry: createStairEdgeGeometry(
        profile.stepCount,
        profile.landingRatio,
        profile.baseRatio
      ),
      geometry: createStairGeometry(
        profile.stepCount,
        profile.landingRatio,
        profile.baseRatio
      )
    };
  }
  if (profile.kind === "stepped-roof") {
    return {
      edgeGeometry: createSteppedRoofEdgeGeometry(profile.stepCount, profile.baseRatio),
      geometry: createSteppedRoofGeometry(profile.stepCount, profile.baseRatio)
    };
  }
  if (profile.kind === "arcade") {
    return {
      edgeGeometry: createArcadeEdgeGeometry(
        profile.width,
        profile.height,
        profile.parameters
      ),
      geometry: createArcadeGeometry(
        profile.width,
        profile.height,
        profile.parameters
      )
    };
  }
  if (profile.kind === "cut") {
    return {
      edgeGeometry: createRectangleCutEdgeGeometry(
        profile.cutPattern,
        profile.width,
        profile.height,
        profile.mullionSize
      ),
      geometry: createRectangleCutGeometry(
        profile.cutPattern,
        profile.width,
        profile.height,
        profile.mullionSize
      )
    };
  }
  const geometry = new THREE.BoxGeometry(1, 1, 1);
  return { edgeGeometry: new THREE.EdgesGeometry(geometry, 1), geometry };
}

export function createKirigamiInteractionView(group: THREE.Group): KirigamiInteractionView {
  const proxies = new Map<string, ProxyVisual>();
  let selectedSourceIds = new Set<string>();

  function createProxy(transform: KirigamiProxyTransform): ProxyVisual {
    const { edgeGeometry, geometry } = proxyGeometries(
      transform.profile,
      transform.surfacePositions,
      transform.surfaceIndices
    );
    const material = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      colorWrite: false,
      depthWrite: false,
      opacity: 0,
      side: transform.profile.kind === "cut" ? THREE.DoubleSide : THREE.FrontSide,
      transparent: true
    });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = `kirigami-interaction:${transform.id}`;
    mesh.userData.sourceId = transform.id;

    const classifier = !transform.surfacePositions
      && (transform.profile.kind === "stair" || transform.profile.kind === "stepped-roof")
      ? classifyStairLocalFace
      : classifyBoxLocalFace;
    const highlights = transform.profile.kind === "cut"
      ? new Map<string, THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>>()
      : createFaceHighlightMeshes(geometry, classifier);
    highlights.forEach((highlight) => {
      highlight.material.color.setHex(ACTIVE_FACE_COLOR);
      highlight.material.depthTest = false;
      mesh.add(highlight);
    });

    const outlineGeometry = transform.selectionEdgePositions
      ? new THREE.BufferGeometry().setAttribute(
          "position",
          new THREE.Float32BufferAttribute(transform.selectionEdgePositions, 3)
        )
      : edgeGeometry;
    if (transform.selectionEdgePositions) edgeGeometry.dispose();
    const outline = new THREE.LineSegments(
      outlineGeometry,
      new THREE.LineDashedMaterial({
        color: SELECTION_OUTLINE_COLOR,
        dashSize: transform.selectionEdgePositions ? 14 : 0.04,
        depthTest: false,
        gapSize: transform.selectionEdgePositions ? 7 : 0.025,
        opacity: 0.95,
        transparent: true
      })
    );
    outline.computeLineDistances();
    outline.name = `kirigami-selection:${transform.id}`;
    outline.renderOrder = 7;
    addVisibleSelectionEdges(outline);
    outline.visible = false;
    group.add(outline);

    const edgeHighlight = new THREE.LineSegments(
      new THREE.BufferGeometry(),
      new THREE.LineBasicMaterial({ color: ACTIVE_FACE_COLOR, depthTest: false })
    );
    edgeHighlight.renderOrder = 8;
    edgeHighlight.visible = false;
    mesh.add(edgeHighlight);
    group.add(mesh);
    return {
      edgeHighlight,
      highlights,
      mesh,
      outline,
      profileKey: proxyVisualKey(transform),
      profileKind: transform.profile.kind,
      usesCompletedSurface: Boolean(transform.surfacePositions)
    };
  }

  function disposeProxy(proxy: ProxyVisual): void {
    proxy.mesh.parent?.remove(proxy.mesh);
    proxy.outline.parent?.remove(proxy.outline);
    disposeSelectionEdgeOutline(proxy.outline);
    proxy.mesh.traverse((object) => {
      if (!(object instanceof THREE.Mesh || object instanceof THREE.LineSegments)) return;
      object.geometry.dispose();
      const materials = Array.isArray(object.material) ? object.material : [object.material];
      materials.forEach((material) => material.dispose());
    });
  }

  function clearHover(): void {
    proxies.forEach((proxy) => {
      proxy.highlights.forEach((highlight) => { highlight.visible = false; });
      proxy.edgeHighlight.visible = false;
    });
  }

  function setCutEdgeHighlight(proxy: ProxyVisual, segments: number[]): void {
    const positions = proxy.outline.geometry.getAttribute("position") as THREE.BufferAttribute;
    const selectedPositions: number[] = [];
    segments.forEach((segment) => {
      const start = segment * 2;
      if (start + 1 >= positions.count) return;
      selectedPositions.push(
        positions.getX(start), positions.getY(start), positions.getZ(start),
        positions.getX(start + 1), positions.getY(start + 1), positions.getZ(start + 1)
      );
    });
    proxy.edgeHighlight.geometry.dispose();
    proxy.edgeHighlight.geometry = new THREE.BufferGeometry();
    proxy.edgeHighlight.geometry.setAttribute(
      "position",
      new THREE.Float32BufferAttribute(selectedPositions, 3)
    );
    proxy.edgeHighlight.visible = selectedPositions.length > 0;
  }

  function syncSelection(): void {
    proxies.forEach((proxy, sourceId) => {
      const selected = selectedSourceIds.has(sourceId);
      proxy.outline.visible = selected;
      if (proxy.profileKind !== "cut") return;
      proxy.mesh.material.color.setHex(CUT_FACE_COLOR);
      proxy.mesh.material.colorWrite = selected;
      proxy.mesh.material.depthTest = false;
      proxy.mesh.material.opacity = selected ? 0.46 : 0;
      proxy.mesh.renderOrder = 6;
    });
  }

  return {
    clear(): void {
      proxies.forEach(disposeProxy);
      proxies.clear();
      selectedSourceIds.clear();
    },

    hitTest(raycaster): KirigamiProxyFaceHit | null {
      const solidMeshes = Array.from(proxies.values())
        .filter((proxy) => proxy.profileKind !== "cut")
        .map((proxy) => proxy.mesh);
      const hit = raycaster.intersectObjects(solidMeshes, false)[0];
      if (!hit?.face) return null;
      const sourceId = String(hit.object.userData.sourceId ?? "");
      const proxy = proxies.get(sourceId);
      if (!sourceId || !proxy) return null;
      const localNormal = hit.face.normal.clone();
      const highlightKey = !proxy.usesCompletedSurface
        && (proxy.profileKind === "stair" || proxy.profileKind === "stepped-roof")
        ? classifyStairLocalFace(localNormal)
        : classifyBoxLocalFace(localNormal);
      return {
        highlightKey,
        localNormal,
        sourceId,
        worldNormal: localNormal.clone().transformDirection(hit.object.matrixWorld),
        worldPoint: hit.point.clone()
      };
    },

    setSelectionColor(color): void {
      proxies.forEach((proxy) => setSelectionEdgeColor(proxy.outline, color));
    },

    setSelectionWidth(lineWidth): void {
      proxies.forEach((proxy) => setSelectionEdgeWidth(proxy.outline, lineWidth));
    },

    setHoveredFace(sourceId, highlightKey, edgeSegments): void {
      clearHover();
      if (!sourceId || !highlightKey) return;
      const proxy = proxies.get(sourceId);
      if (!proxy) return;
      if (proxy.profileKind === "cut") {
        setCutEdgeHighlight(proxy, edgeSegments ?? []);
        return;
      }
      const highlight = proxy.highlights.get(highlightKey);
      if (highlight) highlight.visible = true;
    },

    setSelectedSourceIds(sourceIds): void {
      selectedSourceIds = new Set(sourceIds);
      syncSelection();
    },

    sourceIdAtRaycaster(raycaster): string | null {
      const cutMeshes = Array.from(proxies.values())
        .filter((proxy) => proxy.profileKind === "cut")
        .map((proxy) => proxy.mesh);
      const cutHit = raycaster.intersectObjects(cutMeshes, false)[0];
      if (cutHit) return String(cutHit.object.userData.sourceId ?? "") || null;
      const hit = raycaster.intersectObjects(Array.from(proxies.values(), (proxy) => proxy.mesh), false)[0];
      return hit ? String(hit.object.userData.sourceId ?? "") || null : null;
    },

    sync(transforms): void {
      const activeIds = new Set(transforms.map((transform) => transform.id));
      proxies.forEach((proxy, sourceId) => {
        if (activeIds.has(sourceId)) return;
        disposeProxy(proxy);
        proxies.delete(sourceId);
      });
      transforms.forEach((transform) => {
        const existing = proxies.get(transform.id);
        const profileKey = proxyVisualKey(transform);
        if (existing && existing.profileKey !== profileKey) {
          disposeProxy(existing);
          proxies.delete(transform.id);
        }
        const proxy = proxies.get(transform.id) ?? createProxy(transform);
        proxies.set(transform.id, proxy);
        if (transform.surfacePositions) {
          proxy.mesh.position.set(0, 0, 0);
          proxy.mesh.quaternion.identity();
          proxy.mesh.scale.set(1, 1, 1);
        } else {
          proxy.mesh.position.fromArray(transform.position);
          proxy.mesh.quaternion.fromArray(transform.quaternion);
          proxy.mesh.scale.fromArray(transform.size);
        }
        proxy.mesh.updateMatrixWorld(true);
        if (transform.selectionEdgePositions) {
          proxy.outline.position.set(0, 0, 0);
          proxy.outline.quaternion.identity();
          proxy.outline.scale.set(1, 1, 1);
        } else {
          proxy.outline.position.fromArray(transform.position);
          proxy.outline.quaternion.fromArray(transform.quaternion);
          proxy.outline.scale.fromArray(transform.size);
        }
        proxy.outline.updateMatrixWorld(true);
      });
      syncSelection();
    },

    worldPoint(sourceId, localPoint): THREE.Vector3 | null {
      const proxy = proxies.get(sourceId);
      if (!proxy) return null;
      return proxy.mesh.localToWorld(localPoint.clone());
    }
  };
}
