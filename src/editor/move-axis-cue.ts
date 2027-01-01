import { type AxisName } from "./translation-gizmo.ts";

interface ScreenPoint { x: number; y: number }

const LINE_OVERHANG = 30;
const SVG_NAMESPACE = "http://www.w3.org/2000/svg";

/** Lengthens a screen line at both ends, so its arrowheads clear the module. */
export function extendLine(start: ScreenPoint, end: ScreenPoint, overhang: number): [ScreenPoint, ScreenPoint] {
  const length = Math.hypot(end.x - start.x, end.y - start.y);
  if (length < 0.01) return [start, end];
  const x = (end.x - start.x) / length * overhang;
  const y = (end.y - start.y) / length * overhang;
  return [{ x: start.x - x, y: start.y - y }, { x: end.x + x, y: end.y + y }];
}

/** The name on the gizmo: the selected module's, or how many modules will move together. */
export function moveLabel(names: readonly string[]): string {
  if (names.length > 1) return `${names.length} modules`;
  return displayModuleName(names[0] ?? "");
}

export function displayModuleName(name: string): string {
  return name.toLowerCase().replace(/\b0+(\d+)\b/g, "$1");
}

export interface MoveAxisCue {
  /** Draws the two-way arrow through the module's extent, in coordinates of the host element. */
  show(axis: AxisName, start: ScreenPoint, end: ScreenPoint): void;
  hide(): void;
}

/** The line across the selected module that shows which way a gizmo arrow moves it. */
export function createMoveAxisCue(host: HTMLElement): MoveAxisCue {
  const svg = document.createElementNS(SVG_NAMESPACE, "svg");
  svg.classList.add("move-axis-cue");
  svg.setAttribute("aria-hidden", "true");
  svg.style.display = "none";
  svg.innerHTML = `<defs><marker id="move-axis-cue-head" viewBox="0 0 10 10" refX="5" refY="5"
    markerWidth="11" markerHeight="11" markerUnits="userSpaceOnUse" orient="auto-start-reverse">
    <path d="M0 0 L10 5 L0 10 Z" fill="context-stroke" /></marker></defs>
    <line class="move-axis-cue-halo" />
    <line class="move-axis-cue-line" marker-start="url(#move-axis-cue-head)" marker-end="url(#move-axis-cue-head)" />`;
  host.append(svg);
  const lines = svg.querySelectorAll("line");
  return {
    show(axis, start, end): void {
      const [from, to] = extendLine(start, end, LINE_OVERHANG);
      lines.forEach((line) => {
        line.setAttribute("x1", String(from.x));
        line.setAttribute("y1", String(from.y));
        line.setAttribute("x2", String(to.x));
        line.setAttribute("y2", String(to.y));
      });
      svg.dataset.axis = axis;
      svg.style.display = "";
    },
    hide(): void {
      svg.style.display = "none";
    }
  };
}
