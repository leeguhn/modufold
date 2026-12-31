import * as THREE from "three";
import type { SnapAlignment, SnapBounds3 } from "./module-snap.ts";

const GUIDE_COLOR = 0xff2a2a;
const GUIDE_PADDING = 8;

function translatedBounds(
  bounds: SnapBounds3,
  delta: { x: number; y: number; z: number },
  response?: SnapBounds3
): SnapBounds3 {
  return {
    min: {
      x: bounds.min.x + delta.x * (response?.min.x ?? 1),
      y: bounds.min.y + delta.y * (response?.min.y ?? 1),
      z: bounds.min.z + delta.z * (response?.min.z ?? 1)
    },
    max: {
      x: bounds.max.x + delta.x * (response?.max.x ?? 1),
      y: bounds.max.y + delta.y * (response?.max.y ?? 1),
      z: bounds.max.z + delta.z * (response?.max.z ?? 1)
    }
  };
}

function center(bounds: SnapBounds3, axis: "x" | "y" | "z"): number {
  return (bounds.min[axis] + bounds.max[axis]) / 2;
}

function guidePoints(
  alignment: SnapAlignment,
  delta: { x: number; y: number; z: number }
): [THREE.Vector3, THREE.Vector3] {
  const moving = translatedBounds(alignment.movingBounds, delta, alignment.translationResponse);
  const target = alignment.targetBounds;
  const secondary = alignment.secondaryTargetBounds;
  const guideX = center(moving, "x");
  const minY = Math.min(moving.min.y, target.min.y, secondary?.min.y ?? Infinity);
  const maxY = Math.max(moving.max.y, target.max.y, secondary?.max.y ?? -Infinity);
  const minZ = Math.min(moving.min.z, target.min.z, secondary?.min.z ?? Infinity);
  const maxZ = Math.max(moving.max.z, target.max.z, secondary?.max.z ?? -Infinity);

  if (alignment.axis === "z") {
    return [
      new THREE.Vector3(guideX, minY - GUIDE_PADDING, alignment.coordinate),
      new THREE.Vector3(guideX, maxY + GUIDE_PADDING, alignment.coordinate)
    ];
  }
  if (alignment.axis === "y") {
    return [
      new THREE.Vector3(guideX, alignment.coordinate, minZ - GUIDE_PADDING),
      new THREE.Vector3(guideX, alignment.coordinate, maxZ + GUIDE_PADDING)
    ];
  }

  const sharedY = (center(moving, "y") + center(target, "y")) / 2;
  return [
    new THREE.Vector3(alignment.coordinate, sharedY, minZ - GUIDE_PADDING),
    new THREE.Vector3(alignment.coordinate, sharedY, maxZ + GUIDE_PADDING)
  ];
}

export interface AlignmentGuideView {
  readonly group: THREE.Group;
  clear(): void;
  show(alignments: readonly SnapAlignment[], delta: { x: number; y: number; z: number }): void;
}

export function createAlignmentGuideView(): AlignmentGuideView {
  const group = new THREE.Group();
  group.name = "module-alignment-guides";

  function clear(): void {
    for (const child of [...group.children]) {
      group.remove(child);
      const line = child as THREE.Line;
      line.geometry.dispose();
      (line.material as THREE.Material).dispose();
    }
  }

  function show(
    alignments: readonly SnapAlignment[],
    delta: { x: number; y: number; z: number }
  ): void {
    clear();
    for (const alignment of alignments) {
      const geometry = new THREE.BufferGeometry().setFromPoints(guidePoints(alignment, delta));
      const material = new THREE.LineDashedMaterial({
        color: GUIDE_COLOR,
        dashSize: 7,
        gapSize: 5,
        depthTest: false,
        transparent: true,
        opacity: 0.95
      });
      const line = new THREE.Line(geometry, material);
      line.computeLineDistances();
      line.renderOrder = 1000;
      group.add(line);
    }
  }

  return { group, clear, show };
}
