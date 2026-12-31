import * as THREE from "three";
import type { OrbitControls } from "three/addons/controls/OrbitControls.js";
import type { CameraViewState, ViewMode } from "./editor-state.ts";

interface AuthoringFrame {
  baseX: number;
  baseZ: number;
  centerY: number;
}

interface CameraViewControllerOptions {
  camera: THREE.PerspectiveCamera;
  getAuthoringFrame(): AuthoringFrame | null;
  getInputScale(): number | null;
  maximumDistance: number;
  minimumDistance: number;
  orbit: OrbitControls;
}

export interface CameraViewController {
  configureDistanceLimits(mode: ViewMode): void;
  restore(mode: ViewMode): void;
  save(mode: ViewMode): void;
  sync(from: ViewMode, to: ViewMode): void;
}

export function createCameraViewController(
  options: CameraViewControllerOptions
): CameraViewController {
  const states: Partial<Record<ViewMode, CameraViewState>> = {};

  return {
    configureDistanceLimits(mode): void {
      const scale = mode === "kirigami" ? options.getInputScale() ?? 1 : 1;
      options.orbit.minDistance = options.minimumDistance * scale;
      options.orbit.maxDistance = options.maximumDistance * scale;
    },

    restore(mode): void {
      const state = states[mode];
      if (!state) return;
      options.camera.position.copy(state.position);
      options.orbit.target.copy(state.target);
      options.camera.zoom = state.zoom;
      options.camera.updateProjectionMatrix();
      options.orbit.update();
    },

    save(mode): void {
      states[mode] = {
        position: options.camera.position.clone(),
        target: options.orbit.target.clone(),
        zoom: options.camera.zoom
      };
    },

    sync(from, to): void {
      const source = states[from];
      const scale = options.getInputScale();
      const frame = options.getAuthoringFrame();
      if (!source || !scale || !frame) return;

      const mapPoint = (point: THREE.Vector3): THREE.Vector3 => {
        if (from === "mesh" && to === "kirigami") {
          return new THREE.Vector3(
            (point.x - frame.baseX) * scale,
            (point.y - frame.centerY) * scale,
            (point.z - frame.baseZ) * scale
          );
        }
        return new THREE.Vector3(
          point.x / scale + frame.baseX,
          point.y / scale + frame.centerY,
          point.z / scale + frame.baseZ
        );
      };

      states[to] = {
        position: mapPoint(source.position),
        target: mapPoint(source.target),
        zoom: source.zoom
      };
    }
  };
}
