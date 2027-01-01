import * as THREE from "three";

export type AxisName = "x" | "y" | "z";

export const AXIS_NAMES: AxisName[] = ["x", "y", "z"];

export interface TranslationGizmo {
  element: HTMLDivElement;
  axes: Map<AxisName, HTMLButtonElement>;
  update(camera: THREE.Camera, flatProjection?: Readonly<Record<AxisName, { x: number; y: number }>>): void;
  /** The arrow a press belongs to. Arrows that overlap on screen share the press area. */
  axisAt(clientX: number, clientY: number): AxisName;
  /** The arrow under the pointer, or null. */
  hoveredAxis(): AxisName | null;
  /** Dims the other arrows while one is pointed at or dragged. */
  setActiveAxis(axis: AxisName | null): void;
  setLabel(text: string): void;
  setVisible(visible: boolean): void;
}

/** The axis whose arrow, drawn at its angle from the center, points closest to the given offset. */
export function nearestAxis(
  offset: { x: number; y: number },
  angles: Readonly<Record<AxisName, number>>
): AxisName {
  const pointer = Math.atan2(offset.y, offset.x);
  const separation = (axis: AxisName) => 1 - Math.cos(pointer - angles[axis]);
  return AXIS_NAMES.reduce((best, axis) => separation(axis) < separation(best) ? axis : best);
}

export function createTranslationGizmo(host: HTMLElement): TranslationGizmo {
  const element = document.createElement("div");
  element.className = "translation-gizmo-control";
  const axes = new Map<AxisName, HTMLButtonElement>();
  for (const axis of AXIS_NAMES) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = `translation-axis translation-axis-${axis}`;
    button.dataset.axis = axis;
    button.setAttribute("aria-label", `Move selected module along the ${axis.toUpperCase()} axis`);
    button.innerHTML = `<span>${axis.toUpperCase()}</span>`;
    element.append(button);
    axes.set(axis, button);
  }
  const center = document.createElement("i");
  center.className = "translation-origin";
  element.append(center);
  const label = document.createElement("output");
  label.className = "translation-label";
  element.append(label);
  let hoverPoint: { x: number; y: number } | null = null;
  element.addEventListener("pointermove", (event) => {
    hoverPoint = { x: event.clientX, y: event.clientY };
  });
  element.addEventListener("pointerleave", () => { hoverPoint = null; });
  const inverseCameraRotation = new THREE.Quaternion();
  const cameraDirection = new THREE.Vector3();
  const fallbackAngles: Record<AxisName, number> = { x: 0, y: 2.35, z: -1.57 };
  const angles: Record<AxisName, number> = { ...fallbackAngles };

  const axisAt = (clientX: number, clientY: number): AxisName => {
    const bounds = element.getBoundingClientRect();
    return nearestAxis({
      x: clientX - (bounds.left + bounds.width / 2),
      y: clientY - (bounds.top + bounds.height / 2)
    }, angles);
  };

  return {
    element,
    axes,
    axisAt,
    hoveredAxis: () => hoverPoint && axisAt(hoverPoint.x, hoverPoint.y),
    setActiveAxis(axis): void {
      element.dataset.activeAxis = axis ?? "";
    },
    setLabel(text): void {
      if (label.textContent !== text) label.textContent = text;
    },
    update(activeCamera, flatProjection): void {
      inverseCameraRotation.copy(activeCamera.quaternion).invert();
      for (const axis of AXIS_NAMES) {
        const flatDirection = flatProjection?.[axis];
        cameraDirection.set(axis === "x" ? 1 : 0, axis === "y" ? 1 : 0, axis === "z" ? 1 : 0);
        cameraDirection.applyQuaternion(inverseCameraRotation);
        const screenX = flatDirection?.x ?? cameraDirection.x;
        const screenY = flatDirection?.y ?? -cameraDirection.y;
        const projectedLength = Math.hypot(screenX, screenY);
        const angle = projectedLength > 0.08
          ? Math.atan2(screenY, screenX)
          : fallbackAngles[axis];
        angles[axis] = angle;
        const button = axes.get(axis)!;
        button.style.rotate = `${angle}rad`;
        button.style.opacity = String(0.58 + Math.min(1, projectedLength) * 0.42);
        button.style.zIndex = flatDirection ? "3" : String(2 + Math.round((cameraDirection.z + 1) * 10));
        button.dataset.depth = flatDirection || cameraDirection.z >= 0 ? "toward" : "away";
      }
    },
    setVisible(visible): void {
      host.hidden = !visible;
      if (!visible) hoverPoint = null;
    }
  };
}
