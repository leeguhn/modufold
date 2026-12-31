/** Geometry engine: KirigamiRequest in, KirigamiResponse out. */
import type { EngineLine, EngineMesh, KirigamiRequest, KirigamiResponse } from "../editor/protocol.ts";
import { flattenPanels, posePanels, type Flattening, type Pose } from "./fold.ts";
import { buildHinges, type HingeResult } from "./hinges.ts";
import { A4_LONG, A4_SHORT, fitRequest, TOLERANCE, type FittedBox, type FittedScene } from "./input.ts";
import { rotationAboutLine, transformPoint, type Mat4 } from "./math.ts";
import { meshFromPolygon } from "./mesh.ts";
import { cutPanels } from "./openings.ts";
import { extractPanels, panelPoint, type Panel } from "./panels.ts";
import { buildPaper, cutHostWall, hostOnlyPaper, type Paper } from "./paper.ts";
import { bounds, type MultiPolygon, type Polygon } from "./polygon.ts";
import { isStableAlong, runProjectionPasses } from "./projection.ts";
import { SolidGrid } from "./solid-grid.ts";

export type EngineFailure = { ok: false; error: string; failureKind: "engine" };

const now = () => (typeof performance !== "undefined" ? performance.now() : Date.now());
const sheetPoint = (x: number, y: number): [number, number, number] => [x, y, 0];
const fragmentIds = (id: string, count: number) => (index: number) => (count === 1 ? id : `${id}-fragment-${index + 1}`);

function paperMeshes(id: string, paper: MultiPolygon, transform?: Mat4): EngineMesh[] {
  const name = fragmentIds(id, paper.length);
  return paper.map((polygon, index) => meshFromPolygon(name(index), polygon, sheetPoint, transform));
}

function sourceIds(panel: Panel, boxes: FittedBox[]): string[] {
  const [u0, v0, u1, v1] = bounds(panel.outline);
  const near = (a: number, b: number) => Math.abs(a - b) <= TOLERANCE * 10;
  const overlap = (min0: number, max0: number, min1: number, max1: number) => max0 >= min1 - TOLERANCE && min0 <= max1 + TOLERANCE;
  const matches = boxes.filter((box) => panel.axis === "X+"
    ? near(box.max[0], panel.plane) && overlap(u0, u1, box.min[1], box.max[1]) && overlap(v0, v1, box.min[2], box.max[2])
    : near(box.max[2], panel.plane) && overlap(u0, u1, box.min[0], box.max[0]) && overlap(v0, v1, box.min[1], box.max[1]));
  return [...new Set(matches.map((box) => box.id))].sort();
}

function panelMeshes(panels: Panel[], fragments: Map<string, MultiPolygon>, transforms: Map<string, Mat4>, boxes: FittedBox[]): EngineMesh[] {
  const output: EngineMesh[] = [];
  for (const panel of panels) {
    const transform = transforms.get(panel.id);
    if (!transform) continue;
    const pieces = fragments.get(panel.id) ?? panel.outline;
    const name = fragmentIds(panel.id, pieces.length);
    const ids = sourceIds(panel, boxes);
    pieces.forEach((polygon, index) => {
      output.push({ ...meshFromPolygon(name(index), polygon, (u, v) => panelPoint(panel, u, v), transform), sourceIds: ids });
    });
  }
  return output;
}

function hingeLines(result: HingeResult, transforms: Map<string, Mat4>, removed: Set<string>): EngineLine[] {
  const output: EngineLine[] = [];
  for (const hinge of result.hinges) {
    if (removed.has(hinge.nodeA) || removed.has(hinge.nodeB)) continue;
    const transform = transforms.get(hinge.nodeA) ?? transforms.get(hinge.nodeB);
    if (!transform) continue;
    output.push({ id: hinge.id, kind: hinge.kind, foldSign: hinge.foldSign,
      points: [transformPoint(transform, hinge.start), transformPoint(transform, hinge.end)] });
  }
  return output;
}

function flatOutline(panel: Panel, transform: Mat4): MultiPolygon {
  return panel.outline.map((polygon): Polygon => polygon.map((ring) => ring.map(([u, v]) => {
    const [x, y] = transformPoint(transform, panelPoint(panel, u, v));
    return [x, y] as [number, number];
  })));
}

interface Stages {
  sourceBreps: number;
  finalBreps: number;
  panels: Panel[];
  hinges: HingeResult;
  flattening: Flattening;
  pose: Pose;
  fragments: Map<string, MultiPolygon>;
  /** Panels an opening removed entirely: no mesh and no hinge lines. */
  removed: Set<string>;
  paper: Paper;
  report: string[];
  diagnostics: string[];
}

function runStages(scene: FittedScene): Stages {
  const source = SolidGrid.fromBoxes(scene.boxes, TOLERANCE);
  const final = runProjectionPasses(source, scene.axisOrder);
  const panels = extractPanels(final);
  const hinges = buildHinges(final, panels);
  const flattening = flattenPanels(panels, hinges);
  const pose = posePanels(panels, hinges, flattening, scene.foldAngleDegrees);
  const fragments = cutPanels(panels, scene.cuts);
  const removed = new Set<string>();
  const removals: string[] = [];
  for (const panel of panels) {
    if ((fragments.get(panel.id) ?? []).length > 0) continue;
    removed.add(panel.id);
    const cut = scene.cuts.find((item) => item.target !== "host-wall" && panel.axis === "X+" && Math.abs(panel.plane - item.x) <= TOLERANCE * 10);
    removals.push(`Opening ${cut?.id ?? "?"} removes panel ${panel.id}.`);
  }
  const flatPanels = panels.filter((panel) => flattening.transforms.has(panel.id))
    .map((panel) => flatOutline(panel, flattening.transforms.get(panel.id)!));
  const paper = buildPaper(flatPanels);
  const count = (kind: string) => hinges.hinges.filter((hinge) => hinge.kind === kind).length;
  const report = [
    `axis_order=${scene.axisOrder}`,
    `X+ check=${isStableAlong(final, "x") ? "OK" : "UNSTABLE"}`,
    `Z+ check=${isStableAlong(final, "z") ? "OK" : "UNSTABLE"}`,
    `panels=${panels.length}, x_panels=${panels.filter((p) => p.axis === "X+").length}, z_panels=${panels.filter((p) => p.axis === "Z+").length}`,
    `hinges=${hinges.hinges.length}, front=${count("FRONT_BASE")}, internal=${count("INTERNAL_XZ")}, back=${count("BACK_BASE")}`,
    `flattened_panels=${flattening.transforms.size - 2}, flat=${flattening.isFlat}, closed=${flattening.isClosed}, max_flatness_error=${flattening.maxFlatnessError.toExponential(8)}, max_closure_error=${flattening.maxClosureError.toExponential(8)}`,
    `pose_angle=${pose.angleDegrees}, posed_panels=${pose.transforms.size - 2}, closed=${pose.isClosed}, max_closure_error=${pose.maxClosureError}`
  ];
  return {
    sourceBreps: source.componentCount(), finalBreps: final.componentCount(), panels, hinges, flattening, pose, fragments, removed, paper, report,
    diagnostics: [...hinges.diagnostics, ...flattening.diagnostics, ...pose.diagnostics, ...removals]
  };
}

function respond(request: KirigamiRequest, scene: FittedScene, started: number): KirigamiResponse {
  const prepared = now();
  const stages = scene.boxes.length > 0 ? runStages(scene) : undefined;
  const paper = stages?.paper ?? hostOnlyPaper();
  let flat = paper.flat;
  let back = paper.back;
  for (const cut of scene.cuts.filter((item) => item.target === "host-wall")) {
    flat = cutHostWall(flat, cut);
    back = cutHostWall(back, cut);
  }
  const foldAngle = Math.max(0, Math.min(90, scene.foldAngleDegrees));
  const backFold = rotationAboutLine((foldAngle * Math.PI) / 180, [0, 1, 0], [0, 0, 0]);
  const spine: EngineLine = { id: "host-sheet-spine", kind: "HOST_SPINE", foldSign: "CENTER",
    points: [[0, paper.bounds.minY, 0], [0, paper.bounds.maxY, 0]] };
  const finished = now();
  const panels = stages?.panels ?? [];
  const empty = new Map<string, Mat4>();
  const fragments = stages?.fragments ?? new Map<string, MultiPolygon>();
  return {
    ok: true,
    adapter: "browser-engine",
    engineConnected: true,
    acceptedSolids: request.solids.length,
    acceptedCuts: (request.cuts ?? []).length,
    engineResult: {
      sourceBreps: stages?.sourceBreps ?? 0,
      finalBreps: stages?.finalBreps ?? 0,
      panels: panels.length,
      xPanels: panels.filter((panel) => panel.axis === "X+").length,
      zPanels: panels.filter((panel) => panel.axis === "Z+").length,
      hinges: stages?.hinges.hinges.length ?? 0,
      flattenedPanels: panels.filter((panel) => stages!.flattening.transforms.has(panel.id)).length,
      posedPanels: panels.filter((panel) => stages!.pose.transforms.has(panel.id)).length,
      flat: stages?.flattening.isFlat ?? true,
      flatClosed: stages?.flattening.isClosed ?? true,
      poseClosed: stages?.pose.isClosed ?? true,
      maxFlatnessError: stages?.flattening.maxFlatnessError ?? 0,
      maxClosureError: stages?.pose.maxClosureError ?? 0,
      inputScale: scene.inputScale,
      timingMs: {
        sourcePreparation: prepared - started,
        preflight: 0,
        finalPipeline: finished - prepared,
        engineCoreTotal: finished - started,
        preflightSkipped: true
      },
      paper: { format: "A4", width: A4_LONG, height: A4_SHORT, foldDimension: "long" },
      diagnostics: stages?.diagnostics ?? [],
      report: stages ? stages.report.join("\n") : `host_sheet_only=True\nopenings=${scene.cuts.length}`,
      posedPaperMeshes: [...paperMeshes("host-sheet-front", paper.front), ...paperMeshes("host-sheet-back", back, backFold)],
      posedSpine: spine,
      posedPanelMeshes: panelMeshes(panels, fragments, stages?.pose.transforms ?? empty, scene.boxes),
      posedHinges: stages ? hingeLines(stages.hinges, stages.pose.transforms, stages.removed) : [],
      template: {
        paperMeshes: paperMeshes("host-sheet-flat", flat),
        panelMeshes: panelMeshes(panels, fragments, stages?.flattening.transforms ?? empty, scene.boxes),
        hinges: stages ? hingeLines(stages.hinges, stages.flattening.transforms, stages.removed) : [],
        paperBounds: paper.bounds,
        spineX: 0,
        spine
      }
    },
    message: "The browser engine reconstructed the semantic modules and completed the kirigami pipeline."
  };
}

export function runKirigamiEngine(request: KirigamiRequest): KirigamiResponse | EngineFailure {
  const started = now();
  try {
    return respond(request, fitRequest(request), started);
  } catch (error) {
    const message = error instanceof Error && error.message ? error.message : "The browser engine failed.";
    return { ok: false, error: message, failureKind: "engine" };
  }
}
