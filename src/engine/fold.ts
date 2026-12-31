/** Rigid flattening onto the sheet and posing at a fold angle (`flattening.py`). */
import { BACK_BASE, FRONT_BASE, type Hinge, type HingeResult } from "./hinges.ts";
import { TOLERANCE } from "./input.ts";
import { identity, multiply, rotationAboutLine, transformDirection, transformPoint, type Mat4, type Vec3 } from "./math.ts";
import { panelPoint, type Panel } from "./panels.ts";

export interface Flattening {
  transforms: Map<string, Mat4>;
  rotations: Map<string, number>;
  parentIds: Map<string, string>;
  parentHingeIds: Map<string, string>;
  backRotationDegrees: number;
  maxFlatnessError: number;
  maxClosureError: number;
  isFlat: boolean;
  isClosed: boolean;
  diagnostics: string[];
}

export interface Pose {
  angleDegrees: number;
  transforms: Map<string, Mat4>;
  maxClosureError: number;
  isClosed: boolean;
  diagnostics: string[];
}

const SPINE_POINT: Vec3 = [0, 0, 0];
const SPINE_DIRECTION: Vec3 = [0, 1, 0];
const distance = (a: Vec3, b: Vec3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

function movedLine(hinge: Hinge, transform: Mat4): [Vec3, Vec3] {
  return [transformPoint(transform, hinge.start), transformPoint(transform, hinge.end)];
}

function lineError([a, b]: [Vec3, Vec3], [c, d]: [Vec3, Vec3]): number {
  return Math.min(Math.max(distance(a, c), distance(b, d)), Math.max(distance(a, d), distance(b, c)));
}

function rotationAboutHinge(angleRadians: number, [from, to]: [Vec3, Vec3]): Mat4 {
  return rotationAboutLine(angleRadians, [to[0] - from[0], to[1] - from[1], to[2] - from[2]], from);
}

const otherNode = (hinge: Hinge, node: string) => (hinge.nodeA === node ? hinge.nodeB : hinge.nodeA);

function selectParentHinges(panels: Panel[], result: HingeResult): { parents: Map<string, Hinge>; diagnostics: string[] } {
  const parents = new Map<string, Hinge>();
  const diagnostics: string[] = [];
  for (const panel of panels) {
    const depth = result.depths.get(panel.id);
    const candidates = result.hinges.filter((hinge) => (hinge.nodeA === panel.id || hinge.nodeB === panel.id)
      && depth !== undefined && result.depths.get(otherNode(hinge, panel.id)) === depth - 1);
    if (candidates.length === 0) {
      diagnostics.push(`Panel ${panel.id} has no parent hinge.`);
      continue;
    }
    parents.set(panel.id, candidates.reduce((best, hinge) =>
      hinge.length > best.length || (hinge.length === best.length && hinge.id > best.id) ? hinge : best));
  }
  return { parents, diagnostics };
}

function childTransform(panel: Panel, parent: Mat4, hinge: Hinge): { transform: Mat4; degrees: number } {
  const moved = movedLine(hinge, parent);
  const normal: Vec3 = panel.axis === "X+" ? [1, 0, 0] : [0, 0, 1];
  let best: { score: number; transform: Mat4; degrees: number } | undefined;
  for (const degrees of [90, -90]) {
    const transform = multiply(rotationAboutHinge((degrees * Math.PI) / 180, moved), parent);
    const turned = transformDirection(transform, normal);
    const score = turned[2] / Math.hypot(...turned);
    if (!best || score > best.score) best = { score, transform, degrees };
  }
  return best!;
}

function chooseBackBase(hinges: Hinge[], transforms: Map<string, Mat4>): { transform: Mat4; degrees: number } {
  let best: { score: number; transform: Mat4; degrees: number } | undefined;
  for (const degrees of [90, -90]) {
    const transform = rotationAboutLine((degrees * Math.PI) / 180, SPINE_DIRECTION, SPINE_POINT);
    const errors: number[] = [];
    for (const hinge of hinges) {
      if (hinge.kind !== "BACK_BASE") continue;
      const panelTransform = transforms.get(otherNode(hinge, BACK_BASE));
      if (!panelTransform) continue;
      errors.push(lineError(movedLine(hinge, panelTransform), movedLine(hinge, transform)));
    }
    const score = errors.length > 0 ? Math.max(...errors) : 0;
    if (!best || score < best.score) best = { score, transform, degrees };
  }
  return best!;
}

function closures(hinges: Hinge[], transforms: Map<string, Mat4>, diagnostics: string[], label: string): { max: number; count: number } {
  let max = 0;
  let count = 0;
  for (const hinge of hinges) {
    const [a, b] = [transforms.get(hinge.nodeA), transforms.get(hinge.nodeB)];
    if (!a || !b) {
      diagnostics.push(`Could not validate ${label}closure for ${hinge.id}.`);
      continue;
    }
    max = Math.max(max, lineError(movedLine(hinge, a), movedLine(hinge, b)));
    count += 1;
  }
  return { max, count };
}

function maxDepth(result: HingeResult): number {
  return Math.max(0, ...result.depths.values());
}

export function flattenPanels(panels: Panel[], result: HingeResult): Flattening {
  const { parents, diagnostics } = selectParentHinges(panels, result);
  const transforms = new Map<string, Mat4>([[FRONT_BASE, identity()]]);
  const rotations = new Map<string, number>();
  const parentIds = new Map<string, string>();
  const parentHingeIds = new Map<string, string>();
  const backDepth = result.depths.get(BACK_BASE);
  let backRotationDegrees = 0;
  const placeBack = () => {
    const back = chooseBackBase(result.hinges, transforms);
    transforms.set(BACK_BASE, back.transform);
    rotations.set(BACK_BASE, back.degrees);
    backRotationDegrees = back.degrees;
  };

  for (let depth = 1; depth <= maxDepth(result); depth += 1) {
    if (backDepth === depth && !transforms.has(BACK_BASE)) placeBack();
    for (const panel of panels) {
      if (result.depths.get(panel.id) !== depth) continue;
      const hinge = parents.get(panel.id);
      if (!hinge) continue;
      const parentId = otherNode(hinge, panel.id);
      const parent = transforms.get(parentId);
      if (!parent) {
        diagnostics.push(`Parent transform ${parentId} for ${panel.id} is missing.`);
        continue;
      }
      const child = childTransform(panel, parent, hinge);
      transforms.set(panel.id, child.transform);
      rotations.set(panel.id, child.degrees);
      parentIds.set(panel.id, parentId);
      parentHingeIds.set(panel.id, hinge.id);
    }
  }
  if (!transforms.has(BACK_BASE)) placeBack();

  let maxFlatnessError = 0;
  let flattened = 0;
  for (const panel of panels) {
    const transform = transforms.get(panel.id);
    if (!transform) continue;
    const zs = panel.outline.flatMap((polygon) => polygon.flat()).map(([u, v]) => transformPoint(transform, panelPoint(panel, u, v))[2]);
    maxFlatnessError = Math.max(maxFlatnessError, Math.max(...zs) - Math.min(...zs));
    flattened += 1;
  }
  const closure = closures(result.hinges, transforms, diagnostics, "");
  const threshold = TOLERANCE * 10;
  return {
    transforms, rotations, parentIds, parentHingeIds, backRotationDegrees,
    maxFlatnessError,
    maxClosureError: closure.max,
    isFlat: maxFlatnessError <= threshold && flattened === panels.length,
    isClosed: closure.max <= threshold && closure.count === result.hinges.length,
    diagnostics
  };
}

export function posePanels(panels: Panel[], result: HingeResult, flattening: Flattening, foldAngleDegrees: number): Pose {
  const angle = Math.max(0, Math.min(90, foldAngleDegrees));
  const flatFraction = 1 - angle / 90;
  const diagnostics: string[] = [];
  if (angle !== foldAngleDegrees) diagnostics.push(`Fold angle ${foldAngleDegrees} was clamped to the 0-90 degree range.`);
  const hingeById = new Map(result.hinges.map((hinge) => [hinge.id, hinge]));
  const transforms = new Map<string, Mat4>([[FRONT_BASE, identity()]]);
  const backRadians = (flattening.backRotationDegrees * flatFraction * Math.PI) / 180;
  const placeBack = () => transforms.set(BACK_BASE, rotationAboutLine(backRadians, SPINE_DIRECTION, SPINE_POINT));
  const backDepth = result.depths.get(BACK_BASE);
  const sorted = [...panels].sort((p, q) => (p.id < q.id ? -1 : p.id > q.id ? 1 : 0));

  for (let depth = 1; depth <= maxDepth(result); depth += 1) {
    if (backDepth === depth && !transforms.has(BACK_BASE)) placeBack();
    for (const panel of sorted) {
      if (result.depths.get(panel.id) !== depth) continue;
      const parentId = flattening.parentIds.get(panel.id);
      const hingeId = flattening.parentHingeIds.get(panel.id);
      const degrees = flattening.rotations.get(panel.id);
      if (parentId === undefined || hingeId === undefined || degrees === undefined) {
        diagnostics.push(`Flat transform plan for ${panel.id} is missing.`);
        continue;
      }
      const parent = transforms.get(parentId);
      const hinge = hingeById.get(hingeId);
      if (!parent || !hinge) {
        diagnostics.push(`Pose parent data for ${panel.id} is missing.`);
        continue;
      }
      const rotation = rotationAboutHinge((degrees * flatFraction * Math.PI) / 180, movedLine(hinge, parent));
      transforms.set(panel.id, multiply(rotation, parent));
    }
  }
  if (!transforms.has(BACK_BASE)) placeBack();
  const closure = closures(result.hinges, transforms, diagnostics, "pose ");
  return {
    angleDegrees: angle,
    transforms,
    maxClosureError: closure.max,
    isClosed: closure.max <= TOLERANCE * 10 && closure.count === result.hinges.length,
    diagnostics
  };
}
