import * as THREE from "three";
import type { Bounds3 } from "./movement-bounds.ts";
import type { EditorModel, ViewMode } from "./editor-state.ts";
import {
  createParallelModuleLayout,
  derivePaperSnapGrid,
  type PaperSnapGrid
} from "./snap-math.ts";
import { deriveA4WallGuide } from "./wall-guide.ts";

export interface AuthoringFrame {
  baseX: number;
  baseZ: number;
  centerY: number;
}

type A4WallGuide = ReturnType<typeof deriveA4WallGuide>;

interface HostSheetOptions {
  getViewMode(): ViewMode;
  isSnapEnabled(): boolean;
  model: EditorModel;
  updateSnapGridDataset(grid: PaperSnapGrid): void;
  viewport: HTMLElement;
}

export interface HostSheetController {
  readonly frame: AuthoringFrame | null;
  readonly group: THREE.Group;
  readonly guide: A4WallGuide | null;
  configureInitialModuleLayout(): void;
  currentSnapGrid(): PaperSnapGrid | null;
  lock(): void;
  paperBounds(): Bounds3 | null;
  update(): void;
}

export function createHostSheetController(options: HostSheetOptions): HostSheetController {
  const visual = createHostSheetVisual();
  let frame: AuthoringFrame | null = null;
  let guide: A4WallGuide | null = null;

  function sourceBounds(): THREE.Box3 {
    const bounds = new THREE.Box3();
    for (const record of options.model.boxes.values()) {
      if (record.kind !== "solid") continue;
      record.mesh.updateWorldMatrix(true, false);
      bounds.expandByObject(record.mesh);
    }
    return bounds;
  }

  const controller: HostSheetController = {
    get frame(): AuthoringFrame | null {
      return frame;
    },

    get group(): THREE.Group {
      return visual.group;
    },

    get guide(): A4WallGuide | null {
      return guide;
    },

    configureInitialModuleLayout(): void {
      if (!guide) return;
      const snapGrid = derivePaperSnapGrid(guide);
      const solids = Array.from(options.model.boxes.values()).filter((record) => record.kind === "solid");
      const layout = createParallelModuleLayout(snapGrid, solids.length);
      solids.forEach((record, index) => {
        const module = layout[index];
        if (!module) return;
        record.size.set(module.size.x, module.size.y, module.size.z);
        record.mesh.scale.copy(record.size);
        record.mesh.position.set(module.position.x, module.position.y, module.position.z);
        record.mesh.rotation.set(0, 0, 0);
      });
      options.updateSnapGridDataset(snapGrid);
    },

    currentSnapGrid(): PaperSnapGrid | null {
      if (!options.isSnapEnabled() || !guide) return null;
      return derivePaperSnapGrid(guide);
    },

    lock(): void {
      if (frame) return;
      const bounds = sourceBounds();
      if (bounds.isEmpty()) return;
      frame = {
        baseX: bounds.min.x,
        baseZ: bounds.min.z,
        centerY: (bounds.min.y + bounds.max.y) / 2
      };
      guide = deriveA4WallGuide(bounds, frame);
    },

    paperBounds(): Bounds3 | null {
      if (!guide) return null;
      return {
        min: { x: guide.baseX, y: guide.minY, z: guide.baseZ },
        max: { x: guide.maxX, y: guide.maxY, z: guide.maxZ }
      };
    },

    update(): void {
      if (!frame || !guide) {
        visual.group.visible = false;
        options.viewport.removeAttribute("data-wall-plane-x");
        return;
      }
      const {
        baseX,
        baseZ,
        minY,
        maxY,
        maxX,
        maxZ,
        width,
        height,
        inputScale: estimatedInputScale
      } = guide;
      const guideX = baseX - 0.5;

      visual.plane.position.set(guideX, (minY + maxY) / 2, (baseZ + maxZ) / 2);
      visual.plane.scale.set(height, width, 1);
      visual.ground.position.set((baseX + maxX) / 2, (minY + maxY) / 2, baseZ - 0.5);
      visual.ground.scale.set(height, width, 1);

      const corners = [
        new THREE.Vector3(guideX, minY, baseZ), new THREE.Vector3(guideX, maxY, baseZ),
        new THREE.Vector3(guideX, maxY, baseZ), new THREE.Vector3(guideX, maxY, maxZ),
        new THREE.Vector3(guideX, maxY, maxZ), new THREE.Vector3(guideX, minY, maxZ),
        new THREE.Vector3(guideX, minY, maxZ), new THREE.Vector3(guideX, minY, baseZ)
      ];
      visual.outline.geometry.dispose();
      visual.outline.geometry = new THREE.BufferGeometry().setFromPoints(corners);

      const groundZ = baseZ - 0.5;
      const groundCorners = [
        new THREE.Vector3(baseX, minY, groundZ), new THREE.Vector3(maxX, minY, groundZ),
        new THREE.Vector3(maxX, minY, groundZ), new THREE.Vector3(maxX, maxY, groundZ),
        new THREE.Vector3(maxX, maxY, groundZ), new THREE.Vector3(baseX, maxY, groundZ),
        new THREE.Vector3(baseX, maxY, groundZ), new THREE.Vector3(baseX, minY, groundZ)
      ];
      visual.groundOutline.geometry.dispose();
      visual.groundOutline.geometry = new THREE.BufferGeometry().setFromPoints(groundCorners);

      visual.fold.geometry.dispose();
      visual.fold.geometry = new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(baseX, minY, baseZ),
        new THREE.Vector3(baseX, maxY, baseZ)
      ]);
      visual.group.visible = options.getViewMode() === "mesh";
      options.viewport.dataset.wallPlaneX = formatNumber(baseX);
      options.viewport.dataset.wallPlaneWidth = formatNumber(width);
      options.viewport.dataset.wallPlaneHeight = formatNumber(height);
      options.viewport.dataset.estimatedInputScale = String(estimatedInputScale);
      options.updateSnapGridDataset(derivePaperSnapGrid({ baseX, baseZ, minY, width, height }));
    }
  };

  return controller;
}

function createHostSheetVisual(): {
  group: THREE.Group;
  plane: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  ground: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  outline: THREE.LineSegments<THREE.BufferGeometry, THREE.LineBasicMaterial>;
  groundOutline: THREE.LineSegments<THREE.BufferGeometry, THREE.LineBasicMaterial>;
  fold: THREE.Line<THREE.BufferGeometry, THREE.LineBasicMaterial>;
} {
  const group = new THREE.Group();
  group.name = "generated-wall-plane-guide";
  const plane = new THREE.Mesh(
    new THREE.PlaneGeometry(1, 1),
    new THREE.MeshBasicMaterial({
      color: 0xd8d8d8,
      opacity: 0.22,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide
    })
  );
  plane.rotation.y = Math.PI / 2;
  plane.renderOrder = -2;
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(1, 1),
    new THREE.MeshBasicMaterial({
      color: 0xe5e5e5,
      opacity: 0.18,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide
    })
  );
  ground.renderOrder = -2;
  const outline = new THREE.LineSegments(
    new THREE.BufferGeometry(),
    new THREE.LineBasicMaterial({ color: 0x777777 })
  );
  outline.renderOrder = -1;
  const groundOutline = new THREE.LineSegments(
    new THREE.BufferGeometry(),
    new THREE.LineBasicMaterial({ color: 0x777777 })
  );
  groundOutline.renderOrder = -1;
  const fold = new THREE.Line(
    new THREE.BufferGeometry(),
    new THREE.LineBasicMaterial({ color: 0x777777 })
  );
  fold.renderOrder = 1;
  group.add(plane, ground, outline, groundOutline, fold);
  return { group, plane, ground, outline, groundOutline, fold };
}

function formatNumber(value: number): string {
  return Number.isInteger(value) ? String(value) : value.toFixed(2);
}
