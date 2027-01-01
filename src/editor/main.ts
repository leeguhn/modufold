import * as THREE from "three";
import { layoutArchCurve, standardArchRise } from "./arch-module.ts";
import {
  clampArcadeArchCount,
  layoutArcadeOpenings,
  maximumArcadePierThickness,
  minimumArcadeWidth,
  resizeArcadeSupport,
  resizeArcadeWidth,
  type ArcadeParameters,
  type ArcadeSupports
} from "./arcade-module.ts";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { icon } from "@fortawesome/fontawesome-svg-core";
import {
  faMinus,
  faPlus
} from "@fortawesome/free-solid-svg-icons";
import type {
  KirigamiRequest,
  KirigamiResponse
} from "./protocol.ts";
import { kirigamiRequestSignature } from "./protocol.ts";
import {
  solveBoundaryResize,
  stabilizeProjectedScale
} from "./resize-math.ts";
import {
  constrainPositionToBounds,
  constrainResizeToBounds,
  orientedBoxBounds,
  type Bounds3
} from "./movement-bounds.ts";
import {
  DEFAULT_PAPER_SNAP_PERCENT,
  derivePaperSnapGrid,
  snapPositionToPaperGrid,
  snapSizeToPaperGrid,
  type PaperSnapGrid
} from "./snap-math.ts";
import {
  buildKirigamiModulePreset,
  type PresetEditorState
} from "./preset.ts";
import {
  snapBoundSetsToNearbyPlanes,
  snapBoundsToNearbyCenters,
  snapBoundsToNearbyMidpoints,
  snapBoundsToNearbyPlanes,
  snapBoundsToReferenceMidpoints,
  snapMovingBoundaryToNearbyPlane,
  type SnapBounds3,
  type SnapMidpointReferencePair
} from "./module-snap.ts";
import { createAlignmentGuideView } from "./alignment-guides.ts";
import {
  clampStepCount,
  layoutEqualStair,
  normalizeQuarterTurns,
  resizeStairBaseWorldBoundary,
  resizeStairWorldBoundary,
  resizeStairWorldBoundaryFromAnchor,
  stairEnvelope,
  type QuarterTurn,
  type StairModuleState
} from "./stair-module.ts";
import { layoutSteppedRoof } from "./roof-module.ts";
import { mountAppShell } from "./app-shell.ts";
import { createDiagnosticsController } from "./diagnostics.ts";
import { createLayerFoldAnimator } from "./layer-fold-animation.ts";
import { createEngineClient } from "./engine-client.ts";
import { createKirigamiResultRenderer, decodeTemplateSourceIds } from "./result-renderer.ts";
import {
  AXIS_NAMES,
  createTranslationGizmo,
  type AxisName
} from "./translation-gizmo.ts";
import { createMoveAxisCue, displayModuleName, moveLabel } from "./move-axis-cue.ts";
import {
  createEditorModel,
  type BoxRecord,
  type CopiedSource,
  type CutPattern,
  type FaceResizeState,
  type GizmoTranslationState,
  type ModuleClipboard,
  type ResizeFaceHandle,
  type SelectionClipboard,
  type SelectionTranslationState,
  type StairFaceRole,
  type StairModule,
  type UniformScaleAnchor,
  type UniformScaleBaseline,
  type ViewMode
} from "./editor-state.ts";
import {
  ACTIVE_EDGE_COLOR,
  ACTIVE_FACE_COLOR,
  COPIED_EDGE_COLOR,
  MIN_BOX_SIZE,
  NEIGHBOR_SNAP_THRESHOLD_STEPS,
  RESTING_EDGE_COLOR,
  SELECTION_OUTLINE_COLOR
} from "./editor-constants.ts";
import {
  classifyBoxLocalFace,
  classifyStairLocalFace,
  createBoxEdgeGeometry,
  createModuleScene,
  createRectangleCutEdgeGeometry,
  dominantAxis,
  minimumResizeDimension,
  setGeometryEdgeColor
} from "./module-scene.ts";
import { createKirigamiRequestBuilder } from "./request-builder.ts";
import {
  DEFAULT_WINDOW_PANEL_SPACING,
  maximumWindowPanelSpacing
} from "./window-module.ts";
import {
  completedSurfacePayload,
  createCompletedBoxUnionGeometry,
  createProjectionSupportView
} from "./projection-support.ts";
import { createCameraViewController } from "./camera-views.ts";
import { createHostSheetController } from "./host-sheet.ts";
import { createEditorHistory } from "./editor-history.ts";
import {
  addVisibleSelectionEdges,
  disposeSelectionEdgeOutline,
  selectionEdgeWidthForCameraDistance,
  selectionPulseColor,
  setSelectionEdgeColor,
  setSelectionEdgeWidth
} from "./selection-edge-visual.ts";
import { resolveEditablePanelSourceId } from "./panel-provenance.ts";
import {
  TEMPLATE_AXIS_DIRECTION,
  sheetPointFromTemplate,
  sheetPointFromWorld,
  templateFromSheetPoint,
  templateOpeningIsVisible,
  templatePanelNormalAxis,
  templatePointIsCovered,
  templateSideBoundary,
  templateSolidAtPoint,
  templateStairSideBoundary,
  templateUnitsPerRenderedPixel,
  worldBoundaryToLocal,
  type SheetPoint,
  type TemplateFrame,
  type TemplateSolid
} from "./template-interaction.ts";
import {
  createKirigamiInteractionView,
  toKirigamiProxyTransform,
  type KirigamiProxyTransform
} from "./kirigami-interaction-view.ts";
import { maximumNonCoveringCutScale, maximumScaleFactor, scalePivot, scalePoint, verticalScaleValue } from "./uniform-scale.ts";
import { createEmptyA4Template, isEmptyKirigamiRequest } from "./empty-kirigami.ts";
import { buildCricutSvg } from "./cricut-svg-export.ts";
import { editorStateFromPreset, parseKirigamiPreset } from "./preset-import.ts";
import { installPageZoomGuard } from "./page-zoom-guard.ts";
import { isDeselectKey } from "./selection-keys.ts";
import { StillClick } from "./still-click.ts";

const CUT_EDGE_HIT_RADIUS = 14;
const RECTANGLE_CUT_EDGE_DEFINITIONS = [
  { segment: 0, axis: "y", sign: -1, start: [0, -0.5, -0.5], end: [0, -0.5, 0.5] },
  { segment: 1, axis: "y", sign: 1, start: [0, 0.5, -0.5], end: [0, 0.5, 0.5] },
  { segment: 2, axis: "z", sign: -1, start: [0, -0.5, -0.5], end: [0, 0.5, -0.5] },
  { segment: 3, axis: "z", sign: 1, start: [0, -0.5, 0.5], end: [0, 0.5, 0.5] }
] as const;
const MESH_MIN_CAMERA_DISTANCE = 260;
const MESH_MAX_CAMERA_DISTANCE = 4000;
const MIN_FACE_RESIZE_PIXELS_PER_SEMANTIC_UNIT = 0.75;
type EditorSnapshot = PresetEditorState;

type KirigamifyOutcome = "applied" | "superseded" | "failed";

const KIRIGAMI_REGENERATION_DEBOUNCE_MS = 180;
const root = document.querySelector<HTMLElement>("#app");
if (!root) throw new Error("Missing #app root.");

mountAppShell(root);
const viewport = requiredElement<HTMLDivElement>("viewport");
const scene = new THREE.Scene();
scene.background = new THREE.Color(0xffffff);

const camera = new THREE.PerspectiveCamera(36, 1, 1, 10000);
camera.up.set(0, 0, 1);
camera.position.set(720, -850, 580);

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.setClearColor(0xffffff, 1);
viewport.append(renderer.domElement);

const orbit = new OrbitControls(camera, renderer.domElement);
installPageZoomGuard(window);
orbit.target.set(0, 70, 150);
orbit.enableDamping = true;
orbit.dampingFactor = 0.08;
orbit.maxPolarAngle = Math.PI * 0.96;
orbit.minDistance = MESH_MIN_CAMERA_DISTANCE;
orbit.maxDistance = MESH_MAX_CAMERA_DISTANCE;

scene.add(new THREE.AmbientLight(0xffffff, 1.2));
const keyLight = new THREE.DirectionalLight(0xffffff, 2.5);
keyLight.position.set(500, -700, 1200);
scene.add(keyLight);
const fillLight = new THREE.DirectionalLight(0xffffff, 1.1);
fillLight.position.set(-700, 250, -400);
scene.add(fillLight);

const editorModel = createEditorModel();
const { boxes, stairModules, stairVisuals, selected, outlines } = editorModel;
const sourceGroup = new THREE.Group();
sourceGroup.name = "semantic-source-boxes";
scene.add(sourceGroup);
const projectionSupportGroup = new THREE.Group();
projectionSupportGroup.name = "projected-structural-supports";
sourceGroup.add(projectionSupportGroup);
const projectionSupportView = createProjectionSupportView(projectionSupportGroup);
const meshTransformBaselineGroup = new THREE.Group();
meshTransformBaselineGroup.name = "mesh-transform-baselines";
sourceGroup.add(meshTransformBaselineGroup);
const hostSheet = createHostSheetController({
  getViewMode: () => viewMode,
  isSnapEnabled: () => snapEnabled,
  model: editorModel,
  updateSnapGridDataset,
  viewport
});
scene.add(hostSheet.group);
const alignmentGuideView = createAlignmentGuideView();
scene.add(alignmentGuideView.group);
const kirigamiGroup = new THREE.Group();
kirigamiGroup.name = "kirigami-result";
kirigamiGroup.visible = false;
scene.add(kirigamiGroup);
const resultRenderer = createKirigamiResultRenderer(
  kirigamiGroup,
  requiredElement<HTMLButtonElement>("template-preview"),
  requiredElement<HTMLElement>("template-workspace-stage")
);
const kirigamiInteractionGroup = new THREE.Group();
kirigamiInteractionGroup.name = "kirigami-interaction-proxies";
kirigamiInteractionGroup.visible = false;
scene.add(kirigamiInteractionGroup);
const kirigamiInteractionView = createKirigamiInteractionView(kirigamiInteractionGroup);

const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();
let primarySelection: string | null = null;
let nextBoxNumber = 4;
let nextStairNumber = 1;
let nextRoofNumber = 1;
let nextDoorNumber = 1;
let nextArchNumber = 1;
let nextWindowNumber = 1;
let nextFacadeNumber = 1;
let lastPayload: KirigamiRequest | null = null;
let viewMode: ViewMode = "mesh";
let selectedKirigamiSourceId: string | null = null;
let resultStale = true;
let engineRequestInFlight = false;
let latestEngineResult: NonNullable<KirigamiResponse["engineResult"]> | null = null;
let lastSuccessfulRequestSignature: string | null = null;
let hoveredFace: ResizeFaceHandle | null = null;
let faceResize: FaceResizeState | null = null;
const templateEdgeHandles = new Map<SVGLineElement, ResizeFaceHandle>();
const templateOpeningHandles = new Map<SVGPathElement, ResizeFaceHandle>();
let templateHover: ResizeFaceHandle | null = null;
let liveTemplateBusy = false;
let liveTemplateDirty = false;
let snapEnabled = true;
let gizmoTranslation: GizmoTranslationState | null = null;
let uniformScaleBaseline: UniformScaleBaseline | null = null;
let uniformScalePointerId: number | null = null;
const editorHistory = createEditorHistory<EditorSnapshot>();
let historyReady = false;
let restoringHistory = false;
let historyCommitTimer: number | null = null;
let kirigamiRegenerationTimer: number | null = null;
let moduleClipboard: SelectionClipboard | null = null;
let copiedSources: CopiedSource[] = [];
let expandedLayerRecordId: string | null = "Box 01";
let renderedExpandedLayerRecordId: string | null = "Box 01";

const requestBuilder = createKirigamiRequestBuilder({
  getAuthoringFrame: () => hostSheet.frame,
  getAxisOrder: () => requiredElement<HTMLSelectElement>("axis-order").value as "XZ" | "ZX",
  getFoldAngleDegrees: () => Number(requiredElement<HTMLInputElement>("fold-angle").value),
  getInputScale: () => hostSheet.guide?.inputScale ?? 1,
  getWallWidth: () => hostSheet.guide?.width ?? 1,
  model: editorModel
});
const buildKirigamiRequest = requestBuilder.build;

const cameraViews = createCameraViewController({
  camera,
  getAuthoringFrame: () => hostSheet.frame,
  getInputScale: () => latestEngineResult?.inputScale ?? null,
  maximumDistance: MESH_MAX_CAMERA_DISTANCE,
  minimumDistance: MESH_MIN_CAMERA_DISTANCE,
  orbit
});
const configureOrbitDistanceLimits = cameraViews.configureDistanceLimits;
const restoreCameraView = cameraViews.restore;
const saveCameraView = cameraViews.save;
const syncCameraView = cameraViews.sync;

const moduleScene = createModuleScene({
  constrainRecord: constrainRecordToPaper,
  getActiveResize: () => faceResize?.face.record.moduleId
    ? {
        moduleId: faceResize.face.record.moduleId,
        highlightKey: faceResize.face.highlightKey
      }
    : null,
  getCopiedSource: () => copiedSources.at(-1) ?? null,
  hasAuthoringGuide: () => Boolean(hostSheet.guide),
  isSnapEnabled: () => snapEnabled,
  markResultStale,
  model: editorModel,
  setPrimarySelection: (id) => { primarySelection = id; },
  snapRecord: snapRecordToPaperGrid,
  sourceGroup,
  updateMetrics,
  updateSelection
});
const {
  addBox,
  addArcadeRecord,
  addRectangleCutRecord,
  applyStairLayout,
  rebuildStairModule,
  refreshCutVisual,
  refreshArcadeVisual,
  removeBoxRecord,
  removeStairVisual
} = moduleScene;

const layerFoldAnimator = createLayerFoldAnimator(viewport);
const diagnostics = createDiagnosticsController({
  buildCurrentRequest: buildKirigamiRequest,
  closeTransientControls: closeUniformScale,
  getModuleCount: () => boxes.size,
  elements: {
    connection: requiredElement<HTMLButtonElement>("connection"),
    jsonMeta: requiredElement<HTMLElement>("diagnostic-json-meta"),
    jsonOutput: requiredElement<HTMLTextAreaElement>("json-output"),
    logMeta: requiredElement<HTMLElement>("diagnostic-log-meta"),
    logOutput: requiredElement<HTMLTextAreaElement>("log-output"),
    overlay: requiredElement<HTMLElement>("diagnostics-overlay"),
    root,
    templatePreview: requiredElement<HTMLButtonElement>("template-preview"),
    toggle: requiredElement<HTMLButtonElement>("diagnostics-toggle"),
    viewport
  }
});
const showResult = diagnostics.showResult;
const engineClient = createEngineClient();
setEngineStatus("ready");
const translationGizmoHost = requiredElement<HTMLElement>("translation-gizmo");
const translationGizmo = createTranslationGizmo(translationGizmoHost);
translationGizmoHost.append(translationGizmo.element);
const moveAxisCueHost = translationGizmoHost.parentElement!;
const moveAxisCue = createMoveAxisCue(moveAxisCueHost);
translationGizmo.axes.forEach((element) => {
  element.addEventListener("pointerdown", (event) => startGizmoTranslation(event, translationGizmo.axisAt(event.clientX, event.clientY)));
});
window.addEventListener("pointermove", updateGizmoTranslation);
window.addEventListener("pointerup", finishGizmoTranslation);
window.addEventListener("pointercancel", finishGizmoTranslation);

addBox("Box 01", [280, 200, 280], [-120, 50, 140]);
hostSheet.lock();
hostSheet.configureInitialModuleLayout();
hostSheet.update();
viewport.dataset.snapLocked = "true";
selectOnly("Box 01");
saveCameraView("mesh");
editorHistory.reset(captureEditorSnapshot());
historyReady = true;
syncHistoryControls();

// Registered before the other press handlers, which change the selection.
const stillClick = new StillClick();
renderer.domElement.addEventListener("pointerdown", (event) => {
  stillClick.press(event, selectionClickAction(event, pressedSceneModule(event)));
});
requiredElement<HTMLElement>("template-workspace").addEventListener("pointerdown", (event) => {
  const offPaper = !(event.target as Element).closest("header") && templatePointIsOutsidePaper(event);
  stillClick.press(event, offPaper ? selectionClickAction(event, "empty") : null);
});
window.addEventListener("pointermove", (event) => stillClick.move(event));
window.addEventListener("pointerup", (event) => stillClick.release(event));
window.addEventListener("pointercancel", () => stillClick.cancel());

renderer.domElement.addEventListener("pointerdown", (event) => {
  clearCopiedSourceHighlight();
  const bounds = renderer.domElement.getBoundingClientRect();
  const cutAtPointer = viewMode === "mesh"
    ? findCutAtPointer(event.clientX, event.clientY, bounds)
    : null;
  const faceAtPointer = findInteractiveFace(event.clientX, event.clientY);
  viewport.dataset.lastPointer = `${event.clientX},${event.clientY}`;
  viewport.dataset.faceAtPointer = faceAtPointer?.key ?? "";
  if (faceAtPointer) {
    if (event.shiftKey) {
      toggleSelection(faceAtPointer.record.id);
      if (viewMode === "kirigami") setHoveredFace(faceAtPointer);
      return;
    }
    if (viewMode === "kirigami") {
      setKirigamiSelectionSource(faceAtPointer.record.id);
      selectOnly(faceAtPointer.record.id);
    }
    setHoveredFace(faceAtPointer);
    startFaceResize(event, faceAtPointer);
    event.preventDefault();
    event.stopImmediatePropagation();
    return;
  }
  if (cutAtPointer) {
    if (event.shiftKey) toggleSelection(cutAtPointer.id);
    else if (!selected.has(cutAtPointer.id)) selectOnly(cutAtPointer.id);
    event.preventDefault();
    event.stopImmediatePropagation();
    return;
  }
  if (viewMode === "kirigami") selectKirigamiPanel(event.clientX, event.clientY, event.shiftKey);
});

renderer.domElement.addEventListener("pointermove", (event) => {
  if (faceResize) {
    updateFaceResize(event);
    return;
  }
  setHoveredFace(findInteractiveFace(event.clientX, event.clientY));
});

renderer.domElement.addEventListener("pointerup", finishFaceResize);
renderer.domElement.addEventListener("pointercancel", finishFaceResize);
renderer.domElement.addEventListener("pointerleave", () => {
  if (!faceResize) setHoveredFace(null);
});

requiredElement<HTMLButtonElement>("add-box").addEventListener("click", () => {
  const id = `Box ${String(nextBoxNumber).padStart(2, "0")}`;
  nextBoxNumber += 1;
  const offset = boxes.size * 24;
  addBox(id, [200, 200, 200], [offset, -offset, 100]);
  selectOnlyInCurrentView(id);
});
requiredElement<HTMLButtonElement>("add-stair").addEventListener("click", addStairModule);
requiredElement<HTMLButtonElement>("add-roof").addEventListener("click", addSteppedRoofModule);
requiredElement<HTMLButtonElement>("add-door").addEventListener("click", () => addPlanarCut("door"));
requiredElement<HTMLButtonElement>("add-arch").addEventListener("click", () => addPlanarCut("arch"));
requiredElement<HTMLButtonElement>("add-window").addEventListener("click", () => addPlanarCut("window-four-pane"));

requiredElement<HTMLButtonElement>("delete-selection").addEventListener("click", deleteSelection);
requiredElement<HTMLButtonElement>("duplicate-box").addEventListener("click", duplicateSelection);
requiredElement<HTMLButtonElement>("view-mode-toggle").addEventListener("click", toggleViewMode);
requiredElement<HTMLButtonElement>("snap-toggle").addEventListener("click", toggleSnapLock);
requiredElement<HTMLButtonElement>("uniform-scale-toggle").addEventListener("click", toggleUniformScale);
requiredElement<HTMLInputElement>("uniform-scale-slider").addEventListener("input", applyUniformScale);
requiredElement<HTMLElement>("uniform-scale-slider-panel").addEventListener("pointerdown", startUniformScaleDrag);
window.addEventListener("pointermove", updateUniformScaleDrag);
window.addEventListener("pointerup", finishUniformScaleDrag);
window.addEventListener("pointercancel", finishUniformScaleDrag);
requiredElement<HTMLButtonElement>("undo-change").addEventListener("click", undoEditorChange);
requiredElement<HTMLButtonElement>("redo-change").addEventListener("click", redoEditorChange);
requiredElement<HTMLButtonElement>("load-preset").addEventListener("click", () => {
  requiredElement<HTMLInputElement>("load-preset-input").click();
});
requiredElement<HTMLInputElement>("load-preset-input").addEventListener("change", (event) => {
  void loadPresetFile(event);
});
requiredElement<HTMLButtonElement>("save-preset").addEventListener("click", saveCurrentPreset);
requiredElement<HTMLButtonElement>("copy-module-json").addEventListener("click", copyActiveModuleJson);
requiredElement<HTMLButtonElement>("viewport-help-toggle").addEventListener("click", (event) => {
  const toggle = event.currentTarget as HTMLButtonElement;
  const help = requiredElement<HTMLElement>("viewport-help");
  const open = help.hidden;
  help.hidden = !open;
  toggle.setAttribute("aria-expanded", String(open));
  toggle.setAttribute("aria-label", open ? "Hide interaction help" : "Show interaction help");
  toggle.title = open ? "Hide interaction help" : "Show interaction help";
  toggle.classList.toggle("active", open);
});
requiredElement<HTMLButtonElement>("diagnostics-toggle").addEventListener("click", diagnostics.toggle);
requiredElement<HTMLButtonElement>("connection").addEventListener("click", diagnostics.toggle);
requiredElement<HTMLButtonElement>("download-json").addEventListener("click", diagnostics.downloadCurrentJson);
requiredElement<HTMLButtonElement>("download-logs").addEventListener("click", diagnostics.downloadLogs);
requiredElement<HTMLButtonElement>("template-preview").addEventListener("click", openTemplateWorkspace);
requiredElement<HTMLButtonElement>("template-workspace-close").addEventListener("click", closeTemplateWorkspace);
requiredElement<HTMLButtonElement>("template-print").addEventListener("click", diagnostics.printLatestTemplate);
requiredElement<HTMLButtonElement>("template-cricut-export").addEventListener("click", () => downloadCricutSvg("score"));
requiredElement<HTMLButtonElement>("template-cricut-perforated-export").addEventListener("click", () => downloadCricutSvg("perforate"));
requiredElement<HTMLElement>("template-workspace-stage").addEventListener("click", selectTemplatePanel);
requiredElement<HTMLElement>("template-workspace-stage").addEventListener("pointerdown", startTemplateFaceResize);
requiredElement<HTMLElement>("template-workspace-stage").addEventListener("pointermove", updateTemplatePointer);
requiredElement<HTMLElement>("template-workspace-stage").addEventListener("pointerup", finishFaceResize);
requiredElement<HTMLElement>("template-workspace-stage").addEventListener("pointercancel", finishFaceResize);
requiredElement<HTMLElement>("template-workspace-stage").addEventListener("pointerleave", () => {
  if (!faceResize) setTemplateHover(null);
});
requiredElement<HTMLElement>("template-workspace-stage").addEventListener("keydown", (event) => {
  if (event.key !== "Enter" && event.key !== " ") return;
  selectTemplatePanel(event);
});

window.addEventListener("keydown", (event) => {
  const templateOpen = !requiredElement<HTMLElement>("template-workspace").hidden;
  if (isDeselectKey(event, templateOpen)) {
    clearCurrentSelection();
    return;
  }
  if (event.key === "Escape" && templateOpen) closeTemplateWorkspace();
});

document.querySelectorAll<HTMLInputElement>(".triplet input").forEach((input) => {
  input.addEventListener("input", applyInspectorChange);
  input.addEventListener("change", applyInspectorChange);
});
document.querySelectorAll<HTMLButtonElement>("[data-quarter-turn]").forEach((button) => {
  button.addEventListener("click", applyQuarterTurn);
});

requiredElement<HTMLSelectElement>("axis-order").addEventListener("change", markResultStale);
requiredElement<HTMLInputElement>("fold-angle").addEventListener("input", markResultStale);
requiredElement<HTMLSelectElement>("stair-step-count").addEventListener("change", applyStairStepCount);
requiredElement<HTMLInputElement>("window-panel-spacing").addEventListener("input", applyWindowPanelSpacing);
requiredElement<HTMLInputElement>("window-panel-spacing").addEventListener("change", applyWindowPanelSpacing);
requiredElement<HTMLSelectElement>("arch-mode").addEventListener("change", applyArchMode);
requiredElement<HTMLSelectElement>("arcade-arch-count").addEventListener("change", applyArcadeArchCount);
requiredElement<HTMLInputElement>("arcade-pier-thickness").addEventListener("input", applyArcadePierThickness);
requiredElement<HTMLInputElement>("arcade-pier-thickness").addEventListener("change", applyArcadePierThickness);
requiredElement<HTMLSelectElement>("arcade-supports").addEventListener("change", applyArcadeSupports);

requiredElement<HTMLInputElement>("object-name").addEventListener("change", (event) => {
  if (!primarySelection) return;
  const record = boxes.get(primarySelection);
  const proposed = (event.currentTarget as HTMLInputElement).value.trim();
  if (!record || !proposed) {
    syncInspector();
    return;
  }
  if (record.moduleId) {
    const module = stairModules.get(record.moduleId);
    if (module) module.name = proposed;
    markResultStale();
    syncInspector();
    return;
  }
  if (boxes.has(proposed)) {
    syncInspector();
    return;
  }
  setHoveredFace(null);
  if (record.solidPattern === "facade") {
    boxes.forEach((candidate) => {
      if (candidate.facadeParentId === primarySelection) candidate.facadeParentId = proposed;
    });
  }
  boxes.delete(primarySelection);
  selected.delete(primarySelection);
  const outline = outlines.get(primarySelection);
  outlines.delete(primarySelection);
  record.id = proposed;
  record.mesh.name = proposed;
  boxes.set(proposed, record);
  copiedSources.forEach((source) => {
    if (source.kind !== "stair" && source.id === primarySelection) source.id = proposed;
  });
  viewport.dataset.copiedSource = copiedSources.map((source) => source.id).join(",");
  selected.add(proposed);
  if (outline) outlines.set(proposed, outline);
  primarySelection = proposed;
  expandedLayerRecordId = proposed;
  markResultStale();
  syncInspector();
});

window.addEventListener("keydown", (event) => {
  if (event.ctrlKey || event.metaKey) {
    const key = event.key.toLowerCase();
    if (key === "z" && !event.shiftKey) {
      undoEditorChange();
      event.preventDefault();
      return;
    }
    if (key === "y" || (key === "z" && event.shiftKey)) {
      redoEditorChange();
      event.preventDefault();
      return;
    }
  }
  if (isEditableKeyboardTarget(event.target)) return;
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "c") {
    if (copySelectedModules()) event.preventDefault();
    return;
  }
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "v") {
    if (pasteCopiedModule()) event.preventDefault();
    return;
  }
  if ((event.key === "Delete" || event.key === "Backspace") && !isEditableKeyboardTarget(event.target)) {
    deleteSelection();
  }
});

new ResizeObserver(resizeRenderer).observe(viewport);
resizeRenderer();
animate();

function requiredElement<T extends HTMLElement>(id: string): T {
  const element = document.getElementById(id);
  if (!element) throw new Error(`Missing #${id}.`);
  return element as T;
}

function isEditableKeyboardTarget(target: EventTarget | null): boolean {
  const element = target instanceof HTMLElement ? target : document.activeElement;
  return Boolean(
    element instanceof HTMLElement &&
    (element.matches("input, textarea, select") || element.isContentEditable)
  );
}

function copySelectedModules(): boolean {
  const primaryRecord = primarySelection ? boxes.get(primarySelection) : undefined;
  if (!primaryRecord) return false;
  const items: ModuleClipboard[] = [];
  const sources: CopiedSource[] = [];
  const copiedStairIds = new Set<string>();
  const sourceIds = selected.size > 0 ? Array.from(selected) : [primaryRecord.id];
  for (const id of sourceIds) {
    const record = boxes.get(id);
    if (!record) continue;
    const stair = record.moduleId ? stairModules.get(record.moduleId) : undefined;
    if (stair) {
      if (copiedStairIds.has(stair.id)) continue;
      copiedStairIds.add(stair.id);
      items.push({
        kind: "stair",
        sourceId: `stair:${stair.id}`,
        state: {
          min: { ...stair.min },
          width: stair.width,
          runRise: stair.runRise,
          landingLength: stair.landingLength,
          baseHeight: stair.baseHeight,
          stepCount: stair.stepCount,
          profile: stair.profile,
          orientationQuarterTurns: stair.orientationQuarterTurns
        }
      });
      sources.push({ kind: "stair", id: stair.id });
      continue;
    }
    if (record.solidPattern === "arcade" && record.arcade) {
      items.push({
        kind: "arcade",
        sourceId: record.id,
        size: record.size.toArray(),
        position: record.mesh.position.toArray(),
        parameters: { ...record.arcade },
        facadeParentId: record.facadeParentId,
        facadeSource: record.facadeSource ? { ...record.facadeSource } : undefined
      });
      sources.push({ kind: "arcade", id: record.id });
      continue;
    }
    if (record.kind === "cut") {
      items.push({
        kind: "cut",
        sourceId: record.id,
        size: record.size.toArray(),
        position: record.mesh.position.toArray(),
        cutPattern: record.cutPattern ?? "door",
        mullionSize: record.mullionSize,
        facadeParentId: record.facadeParentId,
        facadeSource: record.facadeSource ? { ...record.facadeSource } : undefined
      });
      sources.push({ kind: "cut", id: record.id });
      continue;
    }
    items.push({
      kind: "box",
      sourceId: record.id,
      size: record.size.toArray(),
      position: record.mesh.position.toArray(),
      orientationQuarterTurns: normalizeQuarterTurns(
        THREE.MathUtils.radToDeg(record.mesh.rotation.z) / 90
      ),
      solidPattern: record.solidPattern === "facade" ? "facade" : undefined,
      facadeSource: record.facadeSource ? { ...record.facadeSource } : undefined
    });
    sources.push({ kind: "box", id: record.id });
  }
  if (items.length === 0) return false;
  const primaryStair = primaryRecord.moduleId ? stairModules.get(primaryRecord.moduleId) : undefined;
  moduleClipboard = {
    items,
    primarySourceId: primaryStair ? `stair:${primaryStair.id}` : primaryRecord.id
  };
  copiedSources = sources;
  viewport.dataset.clipboardKind = items.length === 1 ? items[0]!.kind : "selection";
  viewport.dataset.copiedSource = sources.map((source) => source.id).join(",");
  clearEdgeHighlights();
  updateSelectionOutlines();
  return true;
}

function pasteCopiedModule(): boolean {
  const guide = hostSheet.guide;
  if (!moduleClipboard || !guide) return false;
  const snapGrid = derivePaperSnapGrid(guide);
  const hasSolid = moduleClipboard.items.some((item) => item.kind !== "cut");
  const offset = hasSolid
    ? new THREE.Vector3(snapGrid.step.x * 2, snapGrid.step.y * 2, 0)
    : new THREE.Vector3(0, snapGrid.step.y * 2, snapGrid.step.z * 2);
  const sourceIdMap = new Map<string, string>();
  const pastedIds: string[] = [];
  const orderedItems = [...moduleClipboard.items].sort((first, second) => {
    const priority = (item: ModuleClipboard): number => item.kind === "box" ? 0 : item.kind === "stair" ? 1 : 2;
    return priority(first) - priority(second);
  });
  for (const item of orderedItems) {
    if (item.kind === "stair") {
      const source = item.state;
      const isRoof = source.profile === "stepped-roof";
      const number = isRoof ? nextRoofNumber++ : nextStairNumber++;
      const copy: StairModule = {
        id: `${isRoof ? "roof" : "stair"}-${String(number).padStart(2, "0")}`,
        name: `${isRoof ? "Roof" : "Stair"} ${String(number).padStart(2, "0")}`,
        boxIds: [],
        stepCount: source.stepCount,
        profile: source.profile,
        orientationQuarterTurns: normalizeQuarterTurns(source.orientationQuarterTurns ?? 0),
        width: source.width,
        runRise: source.runRise,
        landingLength: source.landingLength,
        baseHeight: source.baseHeight,
        min: {
          x: source.min.x + offset.x,
          y: source.min.y + offset.y,
          z: source.min.z + offset.z
        }
      };
      stairModules.set(copy.id, copy);
      rebuildStairModule(copy);
      sourceIdMap.set(item.sourceId, copy.boxIds[0]!);
      pastedIds.push(...copy.boxIds);
      continue;
    }
    if (item.kind === "arcade") {
      const id = nextCutIdentity("arch");
      const position = new THREE.Vector3(...item.position).add(offset);
      addArcadeRecord(
        id,
        item.size,
        position.toArray(),
        { ...item.parameters },
        item.facadeSource ? { ...item.facadeSource } : undefined,
        item.facadeParentId ? sourceIdMap.get(item.facadeParentId) : undefined
      );
      sourceIdMap.set(item.sourceId, id);
      pastedIds.push(id);
      continue;
    }
    if (item.kind === "cut") {
      const id = nextCutIdentity(item.cutPattern);
      const position = new THREE.Vector3(...item.position).add(offset);
      addRectangleCutRecord(
        id,
        item.size[1],
        item.size[2],
        position,
        item.cutPattern,
        item.mullionSize,
        item.facadeSource ? { ...item.facadeSource } : undefined,
        item.facadeParentId ? sourceIdMap.get(item.facadeParentId) : undefined
      );
      sourceIdMap.set(item.sourceId, id);
      pastedIds.push(id);
      continue;
    }
    const id = item.solidPattern === "facade"
      ? `Facade ${String(nextFacadeNumber++).padStart(2, "0")}`
      : `Box ${String(nextBoxNumber++).padStart(2, "0")}`;
    const position = new THREE.Vector3(...item.position).add(offset);
    addBox(id, item.size, position.toArray(), {
      skipSnap: true,
      solidPattern: item.solidPattern,
      facadeSource: item.facadeSource ? { ...item.facadeSource } : undefined
    });
    const copy = boxes.get(id);
    if (copy) copy.mesh.rotation.z = item.orientationQuarterTurns * Math.PI / 2;
    sourceIdMap.set(item.sourceId, id);
    pastedIds.push(id);
  }
  selected.clear();
  pastedIds.forEach((id) => selected.add(id));
  primarySelection = sourceIdMap.get(moduleClipboard.primarySourceId) ?? pastedIds.at(-1) ?? null;
  const primaryRecord = primarySelection ? boxes.get(primarySelection) : undefined;
  expandedLayerRecordId = primaryRecord?.moduleId
    ? stairModules.get(primaryRecord.moduleId)?.boxIds[0] ?? primarySelection
    : primarySelection;
  if (viewMode === "kirigami") setKirigamiSelectionSource(primarySelection);
  const pastedTranslation = beginSelectionTranslation();
  if (pastedTranslation) applySelectionTranslation(pastedTranslation, new THREE.Vector3(), null, []);
  markResultStale();
  updateSelectionOutlines();
  syncInspector();
  if (viewMode === "kirigami") scheduleKirigamiRegeneration(0);
  return true;
}

function clearCopiedSourceHighlight(): void {
  if (copiedSources.length === 0) return;
  copiedSources = [];
  viewport.dataset.copiedSource = "";
  clearEdgeHighlights();
  updateSelectionOutlines();
}

function nextCutIdentity(pattern: CutPattern): string {
  if (pattern === "arch") {
    const id = `Arch ${String(nextArchNumber).padStart(2, "0")}`;
    nextArchNumber += 1;
    return id;
  }
  if (pattern === "window-four-pane") {
    const id = `Window ${String(nextWindowNumber).padStart(2, "0")}`;
    nextWindowNumber += 1;
    return id;
  }
  const id = `Door ${String(nextDoorNumber).padStart(2, "0")}`;
  nextDoorNumber += 1;
  return id;
}

function addPlanarCut(pattern: CutPattern): void {
  const guide = hostSheet.guide;
  if (!guide) return;
  const grid = derivePaperSnapGrid(guide);
  const id = nextCutIdentity(pattern);
  const selectedRecord = primarySelection ? boxes.get(primarySelection) : undefined;
  const selectedStair = selectedRecord?.moduleId ? stairModules.get(selectedRecord.moduleId) : undefined;
  const targetBounds = selectedStair
    ? stairEnvelope(selectedStair)
    : selectedRecord?.kind === "solid"
      ? orientedBoxBounds(
          { position: selectedRecord.mesh.position, size: selectedRecord.size },
          selectedRecord.mesh.quaternion
        )
      : null;
  const widthSteps = pattern === "door" ? 4 : 8;
  const width = Math.max(grid.step.y * widthSteps, MIN_BOX_SIZE);
  const heightSteps = pattern === "door" ? 11 : pattern === "arch" ? 12 : 8;
  const height = Math.max(grid.step.z * heightSteps, MIN_BOX_SIZE);
  const centerZ = pattern === "door"
    ? (targetBounds?.min.z ?? guide.baseZ) + height / 2
    : targetBounds
      ? (targetBounds.min.z + targetBounds.max.z) / 2
      : guide.baseZ + guide.height / 2;
  const position = targetBounds
    ? new THREE.Vector3(
        targetBounds.max.x,
        (targetBounds.min.y + targetBounds.max.y) / 2,
        centerZ
      )
    : new THREE.Vector3(
        guide.baseX,
        (guide.minY + guide.maxY) / 2,
        centerZ
      );
  const mullionSize = pattern === "window-four-pane"
    ? Math.min(
        DEFAULT_WINDOW_PANEL_SPACING,
        maximumWindowPanelSpacing(width, height, MIN_BOX_SIZE)
      )
    : undefined;
  addRectangleCutRecord(id, width, height, position, pattern, mullionSize);
  selectOnlyInCurrentView(id);
}

function defaultArcadeParameters(pierThickness: number): ArcadeParameters {
  return {
    archCount: 3,
    pierThickness,
    supports: "none",
    topSupportHeight: pierThickness,
    bottomSupportHeight: pierThickness
  };
}

function applyArchMode(): void {
  const record = primarySelection ? boxes.get(primarySelection) : undefined;
  const mode = requiredElement<HTMLSelectElement>("arch-mode").value;
  const guide = hostSheet.guide;
  if (!record || !guide || !canEditPrimarySelection()) return;
  const isArch = record.kind === "cut" && record.cutPattern === "arch";
  const isArcade = record.solidPattern === "arcade" && record.arcade;
  if ((!isArch && !isArcade) || (mode === "arch" && isArch) || (mode === "arcade" && isArcade)) return;

  const id = record.id;
  if (mode === "arcade" && isArch) {
    const grid = derivePaperSnapGrid(guide);
    const pierThickness = Math.max(MIN_BOX_SIZE, grid.step.y);
    const parameters = defaultArcadeParameters(pierThickness);
    const size: [number, number, number] = [
      Math.max(MIN_BOX_SIZE, grid.step.x * 4),
      record.size.y,
      record.size.z
    ];
    const position: [number, number, number] = [
      record.mesh.position.x - size[0] / 2,
      record.mesh.position.y,
      record.mesh.position.z
    ];
    removeBoxRecord(id);
    addArcadeRecord(id, size, position, parameters);
  } else if (mode === "arch" && isArcade) {
    const opening = layoutArcadeOpenings(record.size.y, record.size.z, record.arcade!, MIN_BOX_SIZE)[0];
    if (!opening) return;
    const position = new THREE.Vector3(
      record.mesh.position.x + record.size.x / 2,
      record.mesh.position.y,
      record.mesh.position.z + opening.centerZ
    );
    removeBoxRecord(id);
    addRectangleCutRecord(id, opening.width, opening.height, position, "arch");
  }
  selectOnlyInCurrentView(id);
  markResultStale();
  if (viewMode === "kirigami") scheduleKirigamiRegeneration(0);
  syncInspector();
}

function applyArcadeArchCount(): void {
  const record = primarySelection ? boxes.get(primarySelection) : undefined;
  if (!record?.arcade || record.solidPattern !== "arcade" || !canEditPrimarySelection()) return;
  record.arcade.archCount = clampArcadeArchCount(
    Number(requiredElement<HTMLSelectElement>("arcade-arch-count").value)
  );
  const minimumWidth = minimumArcadeWidth(
    record.arcade.archCount,
    record.arcade.pierThickness,
    MIN_BOX_SIZE
  );
  if (record.size.y < minimumWidth) {
    const proposed = record.size.clone();
    proposed.y = minimumWidth;
    applyBoundedResize(
      record,
      record.size.clone(),
      record.mesh.position.clone(),
      proposed,
      record.mesh.position.clone(),
      record.mesh.quaternion.clone(),
      "y"
    );
  }
  record.arcade.pierThickness = Math.min(
    record.arcade.pierThickness,
    maximumArcadePierThickness(record.size.y, record.arcade.archCount, MIN_BOX_SIZE)
  );
  refreshArcadeVisual(record);
  markResultStale();
  if (viewMode === "kirigami") scheduleKirigamiRegeneration(0);
  updateSelectionOutlines();
  syncInspector();
}

function applyArcadePierThickness(event: Event): void {
  const record = primarySelection ? boxes.get(primarySelection) : undefined;
  if (!record?.arcade || record.solidPattern !== "arcade" || !canEditPrimarySelection()) return;
  const value = Number((event.currentTarget as HTMLInputElement).value);
  if (!Number.isFinite(value)) return;
  record.arcade.pierThickness = THREE.MathUtils.clamp(
    value,
    MIN_BOX_SIZE,
    Math.max(
      MIN_BOX_SIZE,
      maximumArcadePierThickness(record.size.y, record.arcade.archCount, MIN_BOX_SIZE)
    )
  );
  refreshArcadeVisual(record);
  markResultStale();
  if (event.type === "change" && viewMode === "kirigami") scheduleKirigamiRegeneration(0);
  updateSelectionOutlines();
  syncInspector();
}

function applyArcadeSupports(): void {
  const record = primarySelection ? boxes.get(primarySelection) : undefined;
  if (!record?.arcade || record.solidPattern !== "arcade" || !canEditPrimarySelection()) return;
  record.arcade.supports = requiredElement<HTMLSelectElement>("arcade-supports").value as ArcadeSupports;
  record.arcade.topSupportHeight = Math.max(record.arcade.topSupportHeight, record.arcade.pierThickness);
  record.arcade.bottomSupportHeight = Math.max(record.arcade.bottomSupportHeight, record.arcade.pierThickness);
  refreshArcadeVisual(record);
  markResultStale();
  if (viewMode === "kirigami") scheduleKirigamiRegeneration(0);
  updateSelectionOutlines();
  syncInspector();
}

function addStairModule(): void {
  const guide = hostSheet.guide;
  if (!guide) return;
  const snapGrid = derivePaperSnapGrid(guide);
  const number = nextStairNumber;
  nextStairNumber += 1;
  const module: StairModule = {
    id: `stair-${String(number).padStart(2, "0")}`,
    name: `Stair ${String(number).padStart(2, "0")}`,
    boxIds: [],
    stepCount: 5,
    orientationQuarterTurns: 0,
    width: snapGrid.step.x * 12,
    runRise: snapGrid.step.z * 15,
    landingLength: 0,
    baseHeight: 0,
    min: {
      x: snapGrid.origin.x + snapGrid.step.x * 14,
      y: snapGrid.origin.y + snapGrid.step.y * 6,
      z: snapGrid.origin.z
    }
  };
  stairModules.set(module.id, module);
  rebuildStairModule(module);
  selectOnlyInCurrentView(module.boxIds[0]!);
  markResultStale();
}

function addSteppedRoofModule(): void {
  const guide = hostSheet.guide;
  if (!guide) return;
  const snapGrid = derivePaperSnapGrid(guide);
  const number = nextRoofNumber;
  nextRoofNumber += 1;
  const runRise = Math.min(snapGrid.step.y * 8, snapGrid.step.z * 12);
  const module: StairModule = {
    id: `roof-${String(number).padStart(2, "0")}`,
    name: `Roof ${String(number).padStart(2, "0")}`,
    boxIds: [],
    profile: "stepped-roof",
    stepCount: 8,
    orientationQuarterTurns: 0,
    width: snapGrid.step.x * 10,
    runRise,
    landingLength: 0,
    baseHeight: 0,
    min: {
      x: snapGrid.origin.x + snapGrid.step.x * 14,
      y: snapGrid.origin.y + snapGrid.step.y * 12 - runRise,
      z: snapGrid.origin.z
    }
  };
  stairModules.set(module.id, module);
  rebuildStairModule(module);
  selectOnlyInCurrentView(module.boxIds[0]!);
  markResultStale();
}

function toSnapBounds(bounds: THREE.Box3): SnapBounds3 {
  return {
    min: { x: bounds.min.x, y: bounds.min.y, z: bounds.min.z },
    max: { x: bounds.max.x, y: bounds.max.y, z: bounds.max.z }
  };
}

function stairMemberSnapBounds(module: StairModuleState): SnapBounds3[] {
  const layout = module.profile === "stepped-roof"
    ? layoutSteppedRoof(module)
    : layoutEqualStair(module);
  return layout.map(({ size, position }) => ({
    min: {
      x: position.x - size.x / 2,
      y: position.y - size.y / 2,
      z: position.z - size.z / 2
    },
    max: {
      x: position.x + size.x / 2,
      y: position.y + size.y / 2,
      z: position.z + size.z / 2
    }
  }));
}

function peerModuleBounds(excludedKeys: ReadonlySet<string>): SnapBounds3[] {
  const peers: SnapBounds3[] = [];
  for (const module of stairModules.values()) {
    if (!excludedKeys.has(`stair:${module.id}`)) peers.push(...stairMemberSnapBounds(module));
  }
  for (const record of boxes.values()) {
    if (record.moduleId || excludedKeys.has(`box:${record.id}`)) continue;
    record.mesh.updateWorldMatrix(true, false);
    peers.push(toSnapBounds(new THREE.Box3().setFromObject(record.mesh)));
  }
  return peers;
}

function aggregateSnapBounds(bounds: readonly SnapBounds3[]): SnapBounds3 | null {
  if (bounds.length === 0) return null;
  const aggregate: SnapBounds3 = {
    min: { ...bounds[0]!.min },
    max: { ...bounds[0]!.max }
  };
  for (const item of bounds.slice(1)) {
    for (const axis of AXIS_NAMES) {
      aggregate.min[axis] = Math.min(aggregate.min[axis], item.min[axis]);
      aggregate.max[axis] = Math.max(aggregate.max[axis], item.max[axis]);
    }
  }
  return aggregate;
}

function completedSnapBounds(bounds: SnapBounds3): SnapBounds3 {
  const frame = hostSheet.frame;
  if (!frame) return bounds;
  return {
    min: {
      x: Math.min(frame.baseX, bounds.min.x),
      y: bounds.min.y,
      z: Math.min(frame.baseZ, bounds.min.z)
    },
    max: { ...bounds.max }
  };
}

function translatedSnapBounds(bounds: SnapBounds3, delta: THREE.Vector3): SnapBounds3 {
  return {
    min: {
      x: bounds.min.x + delta.x,
      y: bounds.min.y + delta.y,
      z: bounds.min.z + delta.z
    },
    max: {
      x: bounds.max.x + delta.x,
      y: bounds.max.y + delta.y,
      z: bounds.max.z + delta.z
    }
  };
}

function selectionSnapEnvelope(
  state: SelectionTranslationState,
  delta: THREE.Vector3
): SnapBounds3 | null {
  return aggregateSnapBounds(state.startSnapMembers.map((member) => {
    const translated = translatedSnapBounds(member.bounds, delta);
    return member.completeToSheet ? completedSnapBounds(translated) : translated;
  }));
}

function selectionSnapResponse(
  state: SelectionTranslationState,
  delta: THREE.Vector3,
  current: SnapBounds3
): SnapBounds3 {
  const response: SnapBounds3 = {
    min: { x: 1, y: 1, z: 1 },
    max: { x: 1, y: 1, z: 1 }
  };
  for (const axis of AXIS_NAMES) {
    const sampleDelta = delta.clone();
    sampleDelta[axis] += 1;
    const sample = selectionSnapEnvelope(state, sampleDelta);
    if (!sample) continue;
    response.min[axis] = sample.min[axis] - current.min[axis];
    response.max[axis] = sample.max[axis] - current.max[axis];
  }
  return response;
}

function authoredPeerModuleEnvelopeBounds(excludedKeys: ReadonlySet<string>): SnapBounds3[] {
  const peers: SnapBounds3[] = [];
  for (const module of stairModules.values()) {
    if (excludedKeys.has(`stair:${module.id}`)) continue;
    const envelope = aggregateSnapBounds(stairMemberSnapBounds(module).map(completedSnapBounds));
    if (envelope) peers.push(envelope);
  }
  for (const record of boxes.values()) {
    if (record.moduleId || excludedKeys.has(`box:${record.id}`)) continue;
    record.mesh.updateWorldMatrix(true, false);
    const bounds = toSnapBounds(new THREE.Box3().setFromObject(record.mesh));
    peers.push(record.kind === "solid" ? completedSnapBounds(bounds) : bounds);
  }
  return peers;
}

function paperSnapBounds(): SnapBounds3 | null {
  const paperBounds = hostSheet.paperBounds();
  return paperBounds ? { min: { ...paperBounds.min }, max: { ...paperBounds.max } } : null;
}

function peerModuleEnvelopeBounds(excludedKeys: ReadonlySet<string>): SnapBounds3[] {
  const paper = paperSnapBounds();
  return [
    ...(paper ? [paper] : []),
    ...authoredPeerModuleEnvelopeBounds(excludedKeys)
  ];
}

function paperEdgeModuleCenterReferences(
  excludedKeys: ReadonlySet<string>
): Partial<Record<AxisName, SnapMidpointReferencePair[]>> {
  const paper = paperSnapBounds();
  if (!paper) return {};
  const references: Partial<Record<AxisName, SnapMidpointReferencePair[]>> = {};
  const peers = authoredPeerModuleEnvelopeBounds(excludedKeys);
  for (const axis of AXIS_NAMES) {
    const pairs: SnapMidpointReferencePair[] = [];
    for (const peer of peers) {
      const peerCenter = (peer.min[axis] + peer.max[axis]) / 2;
      pairs.push({
        firstCoordinate: paper.min[axis],
        secondCoordinate: peerCenter,
        firstBounds: paper,
        secondBounds: peer
      });
      pairs.push({
        firstCoordinate: peerCenter,
        secondCoordinate: paper.max[axis],
        firstBounds: peer,
        secondBounds: paper
      });
    }
    references[axis] = pairs;
  }
  return references;
}

function snapThresholds(grid: PaperSnapGrid): { x: number; y: number; z: number } {
  return {
    x: grid.step.x * NEIGHBOR_SNAP_THRESHOLD_STEPS,
    y: grid.step.y * NEIGHBOR_SNAP_THRESHOLD_STEPS,
    z: grid.step.z * NEIGHBOR_SNAP_THRESHOLD_STEPS
  };
}

function magnetizeRecordToPeerPlanes(
  record: BoxRecord,
  grid: PaperSnapGrid | null,
  axes: AxisName[]
): void {
  if (!snapEnabled || !grid || axes.length === 0) return;
  record.mesh.updateWorldMatrix(true, false);
  const bounds = new THREE.Box3().setFromObject(record.mesh);
  const result = snapBoundsToNearbyPlanes(
    toSnapBounds(bounds),
    peerModuleEnvelopeBounds(new Set([`box:${record.id}`])),
    axes,
    snapThresholds(grid)
  );
  record.mesh.position.add(new THREE.Vector3(result.delta.x, result.delta.y, result.delta.z));
  viewport.dataset.neighborSnappedAxes = result.snappedAxes.join("");
}

function magnetizeStairToPeerPlanes(
  module: StairModule,
  grid: PaperSnapGrid | null,
  axes: AxisName[]
): void {
  if (!snapEnabled || !grid || axes.length === 0) return;
  const envelope = aggregateSnapBounds(stairMemberSnapBounds(module));
  if (!envelope) return;
  const result = snapBoundSetsToNearbyPlanes(
    [envelope],
    peerModuleEnvelopeBounds(new Set([`stair:${module.id}`])),
    axes,
    snapThresholds(grid)
  );
  module.min.x += result.delta.x;
  module.min.y += result.delta.y;
  module.min.z += result.delta.z;
  const paperBounds = hostSheet.paperBounds();
  if (paperBounds) constrainStairModulePosition(module, paperBounds);
  viewport.dataset.neighborSnappedAxes = result.snappedAxes.join("");
}

function snapPrimarySelection(grid: PaperSnapGrid | null, axes: AxisName[]): void {
  if (!snapEnabled || !grid || !primarySelection) return;
  const record = boxes.get(primarySelection);
  if (!record) return;
  const snapped = snapPositionToPaperGrid(record.mesh.position, grid, axes);
  record.mesh.position.set(snapped.x, snapped.y, snapped.z);
  magnetizeRecordToPeerPlanes(record, grid, axes);
}

function constrainPrimarySelectionToPaper(): void {
  if (!primarySelection) return;
  const record = boxes.get(primarySelection);
  if (!record) return;
  constrainRecordToPaper(record);
}

function constrainRecordToPaper(record: BoxRecord): void {
  const paperBounds = hostSheet.paperBounds();
  if (!paperBounds) return;
  record.mesh.updateWorldMatrix(true, false);
  const objectBounds = new THREE.Box3().setFromObject(record.mesh);
  const result = constrainPositionToBounds(
    record.mesh.position,
    objectBounds,
    paperBounds
  );
  record.mesh.position.set(result.position.x, result.position.y, result.position.z);
  viewport.dataset.constrainedAxes = result.constrainedAxes.join("");
}

function beginSelectionTranslation(): SelectionTranslationState | null {
  if (!primarySelection) return null;
  const primary = boxes.get(primarySelection);
  if (!primary) return null;
  const startBoxPositions = new Map<string, THREE.Vector3>();
  const startStairMins = new Map<string, THREE.Vector3>();
  const startBounds = new THREE.Box3();
  const startSnapMembers: SelectionTranslationState["startSnapMembers"] = [];
  const excludedPeerKeys = new Set<string>();
  const seenStairs = new Set<string>();
  for (const id of selected) {
    const record = boxes.get(id);
    if (!record) continue;
    if (record.moduleId) {
      if (seenStairs.has(record.moduleId)) continue;
      const module = stairModules.get(record.moduleId);
      if (!module) continue;
      seenStairs.add(module.id);
      excludedPeerKeys.add(`stair:${module.id}`);
      startStairMins.set(module.id, new THREE.Vector3(module.min.x, module.min.y, module.min.z));
      for (const boxId of module.boxIds) {
        const member = boxes.get(boxId);
        if (!member) continue;
        member.mesh.updateWorldMatrix(true, false);
        const memberBounds = new THREE.Box3().setFromObject(member.mesh);
        startBounds.union(memberBounds);
        startSnapMembers.push({ bounds: toSnapBounds(memberBounds), completeToSheet: true });
      }
      continue;
    }
    startBoxPositions.set(id, record.mesh.position.clone());
    excludedPeerKeys.add(`box:${record.id}`);
    record.mesh.updateWorldMatrix(true, false);
    const memberBounds = new THREE.Box3().setFromObject(record.mesh);
    startBounds.union(memberBounds);
    startSnapMembers.push({
      bounds: toSnapBounds(memberBounds),
      completeToSheet: record.kind === "solid"
    });
  }
  if (startBounds.isEmpty()) return null;
  return {
    startPrimary: primary.mesh.position.clone(),
    startBoxPositions,
    startStairMins,
    startBounds,
    startSnapMembers,
    excludedPeerKeys
  };
}

function applySelectionTranslation(
  state: SelectionTranslationState,
  rawDelta: THREE.Vector3,
  snapGrid: PaperSnapGrid | null,
  axes: AxisName[]
): void {
  alignmentGuideView.clear();
  const paperBounds = hostSheet.paperBounds();
  if (!paperBounds) return;
  const delta = rawDelta.clone();
  if (snapEnabled && snapGrid) {
    const proposedPrimary = state.startPrimary.clone().add(delta);
    const snappedPrimary = snapPositionToPaperGrid(proposedPrimary, snapGrid, axes);
    axes.forEach((axis) => { delta[axis] = snappedPrimary[axis] - state.startPrimary[axis]; });
  }
  let proposedBounds = state.startBounds.clone().translate(delta);
  let constrained = constrainPositionToBounds(delta, proposedBounds, paperBounds);
  let finalDelta = new THREE.Vector3(
    constrained.position.x,
    constrained.position.y,
    constrained.position.z
  );
  if (snapEnabled && snapGrid) {
    proposedBounds = state.startBounds.clone().translate(finalDelta);
    const movingEnvelopeBounds = selectionSnapEnvelope(state, finalDelta);
    if (!movingEnvelopeBounds) return;
    const translationResponse = selectionSnapResponse(state, finalDelta, movingEnvelopeBounds);
    const peerEnvelopeBounds = peerModuleEnvelopeBounds(state.excludedPeerKeys);
    const planeSnap = snapBoundSetsToNearbyPlanes(
      [movingEnvelopeBounds],
      peerEnvelopeBounds,
      axes,
      snapThresholds(snapGrid),
      [translationResponse]
    );
    const centerSnap = snapBoundsToNearbyCenters(
      movingEnvelopeBounds,
      peerEnvelopeBounds,
      axes,
      snapThresholds(snapGrid),
      translationResponse
    );
    const midpointSnap = snapBoundsToNearbyMidpoints(
      movingEnvelopeBounds,
      peerEnvelopeBounds,
      axes,
      snapThresholds(snapGrid),
      translationResponse
    );
    const referenceMidpointSnap = snapBoundsToReferenceMidpoints(
      movingEnvelopeBounds,
      paperEdgeModuleCenterReferences(state.excludedPeerKeys),
      axes,
      snapThresholds(snapGrid),
      translationResponse
    );
    const magneticDelta = { x: 0, y: 0, z: 0 };
    const activeAlignments = [] as typeof centerSnap.alignments;
    for (const axis of axes) {
      const candidates = [
        { snap: centerSnap, priority: 0 },
        { snap: midpointSnap, priority: 1 },
        { snap: referenceMidpointSnap, priority: 1 },
        { snap: planeSnap, priority: 2 }
      ].filter(({ snap }) => snap.snappedAxes.includes(axis));
      candidates.sort((first, second) =>
        first.priority - second.priority ||
        Math.abs(first.snap.delta[axis]) - Math.abs(second.snap.delta[axis])
      );
      const best = candidates[0]?.snap;
      if (!best) continue;
      magneticDelta[axis] = best.delta[axis];
      const alignment = best.alignments.find((item) => item.axis === axis);
      if (alignment) activeAlignments.push(alignment);
    }
    finalDelta.add(new THREE.Vector3(magneticDelta.x, magneticDelta.y, magneticDelta.z));
    proposedBounds = state.startBounds.clone().translate(finalDelta);
    constrained = constrainPositionToBounds(finalDelta, proposedBounds, paperBounds);
    finalDelta = new THREE.Vector3(
      constrained.position.x,
      constrained.position.y,
      constrained.position.z
    );
    const snappedAxes = axes.filter((axis) => Math.abs(magneticDelta[axis]) > 1e-9 ||
      planeSnap.snappedAxes.includes(axis) || centerSnap.snappedAxes.includes(axis) ||
      midpointSnap.snappedAxes.includes(axis) || referenceMidpointSnap.snappedAxes.includes(axis));
    viewport.dataset.neighborSnappedAxes = snappedAxes.join("");
    if (viewMode === "mesh" && activeAlignments.length > 0) {
      alignmentGuideView.show(activeAlignments, magneticDelta);
    }
  }
  for (const [id, startPosition] of state.startBoxPositions) {
    boxes.get(id)?.mesh.position.copy(startPosition).add(finalDelta);
  }
  for (const [moduleId, startMin] of state.startStairMins) {
    const module = stairModules.get(moduleId);
    if (!module) continue;
    module.min = {
      x: startMin.x + finalDelta.x,
      y: startMin.y + finalDelta.y,
      z: startMin.z + finalDelta.z
    };
    applyStairLayout(module);
  }
  viewport.dataset.constrainedAxes = constrained.constrainedAxes.join("");
}

function startGizmoTranslation(event: PointerEvent, axis: AxisName): void {
  if (!canEditPrimarySelection() || !primarySelection || gizmoTranslation) return;
  closeUniformScale();
  const origin = selectedGizmoOrigin();
  if (!origin) return;
  const templateMode = templateWorkspaceOpen();
  const projection = templateMode
    ? projectTemplateAxis(axis, 1)
    : projectWorldResizeAxis(origin, axis, 1, interactionDisplayScale());
  if (!projection) return;
  const target = event.currentTarget as HTMLElement;
  const selection = beginSelectionTranslation();
  if (!selection) return;
  beginMeshTransformPreview();
  target.setPointerCapture(event.pointerId);
  gizmoTranslation = {
    axis,
    pointerId: event.pointerId,
    target,
    startClient: new THREE.Vector2(event.clientX, event.clientY),
    screenDirection: projection.screenDirection,
    pixelsPerWorldUnit: projection.pixelsPerWorldUnit,
    selection,
    snapGrid: snapEnabled ? hostSheet.currentSnapGrid() : null,
    templateMode
  };
  orbit.enabled = false;
  viewport.dataset.gizmoAxis = axis;
  viewport.dataset.gizmoDragging = "true";
  event.preventDefault();
  event.stopPropagation();
}

function updateGizmoTranslation(event: PointerEvent): void {
  const state = gizmoTranslation;
  if (!state || event.pointerId !== state.pointerId) return;
  const drag = new THREE.Vector2(event.clientX, event.clientY).sub(state.startClient);
  const distance = drag.dot(state.screenDirection) / state.pixelsPerWorldUnit;
  const rawDelta = new THREE.Vector3();
  rawDelta[state.axis] = distance;
  applySelectionTranslation(state.selection, rawDelta, state.snapGrid, [state.axis]);
  markResultStale();
  if (state.templateMode) void refreshLiveTemplate();
  syncInspector();
  updateSelectionOutlines();
  event.preventDefault();
}

function finishGizmoTranslation(event: PointerEvent): void {
  const state = gizmoTranslation;
  if (!state || event.pointerId !== state.pointerId) return;
  if (state.target.hasPointerCapture(event.pointerId)) {
    state.target.releasePointerCapture(event.pointerId);
  }
  gizmoTranslation = null;
  clearMeshTransformPreview();
  alignmentGuideView.clear();
  viewport.dataset.gizmoAxis = "";
  viewport.dataset.gizmoDragging = "false";
  orbit.enabled = !hoveredFace;
  if ((viewMode === "kirigami" || state.templateMode) && resultStale) scheduleKirigamiRegeneration(0);
  event.preventDefault();
}

/** Center of the selected module in the displayed scene (stairs use their whole envelope). */
function selectedGizmoOrigin(): THREE.Vector3 | null {
  const record = primarySelection ? boxes.get(primarySelection) : undefined;
  if (!record) return null;
  const module = record.moduleId ? stairModules.get(record.moduleId) : undefined;
  const envelope = module ? stairEnvelope(module) : null;
  const semanticOrigin = envelope
    ? new THREE.Vector3(
        (envelope.min.x + envelope.max.x) / 2,
        (envelope.min.y + envelope.max.y) / 2,
        (envelope.min.z + envelope.max.z) / 2
      )
    : record.mesh.position.clone();
  return interactionDisplayPoint(semanticOrigin);
}

/** Direction and scale of a world axis on the open template. */
function selectedModuleNames(): string[] {
  const names = new Map<string, string>();
  selected.forEach((id) => {
    const record = boxes.get(id);
    const module = record?.moduleId ? stairModules.get(record.moduleId) : undefined;
    if (record) names.set(module?.id ?? id, module?.name ?? id);
  });
  return [...names.values()];
}

/** Everything a gizmo drag moves, as one box. */
function selectedBounds(): THREE.Box3 | null {
  const bounds = new THREE.Box3();
  selected.forEach((id) => {
    const record = boxes.get(id);
    if (!record) return;
    const { min, max } = moduleBounds(record);
    bounds.expandByPoint(new THREE.Vector3(min.x, min.y, min.z));
    bounds.expandByPoint(new THREE.Vector3(max.x, max.y, max.z));
  });
  return bounds.isEmpty() ? null : bounds;
}

/** While an arrow is pointed at or dragged, shows its direction across the selection. */
function updateMoveAxisCue(): void {
  const axis = translationGizmoHost.hidden ? null : gizmoTranslation?.axis ?? translationGizmo.hoveredAxis();
  translationGizmo.setActiveAxis(axis);
  const bounds = axis ? selectedBounds() : null;
  const ends = axis && bounds
    ? templateWorkspaceOpen() ? templateMoveLine(bounds, axis) : sceneMoveLine(bounds, axis)
    : null;
  if (!axis || !ends) {
    moveAxisCue.hide();
    return;
  }
  const host = moveAxisCueHost.getBoundingClientRect();
  const [start, end] = ends.map((point) => ({ x: point.x - host.left, y: point.y - host.top }));
  moveAxisCue.show(axis, start!, end!);
}

function sceneMoveLine(bounds: THREE.Box3, axis: AxisName): THREE.Vector2[] | null {
  const canvas = renderer.domElement.getBoundingClientRect();
  const ends = [bounds.min, bounds.max].map((corner) => {
    const point = bounds.getCenter(new THREE.Vector3());
    point[axis] = corner[axis];
    return interactionDisplayPoint(point).project(camera);
  });
  if (ends.some((point) => Math.abs(point.z) >= 1)) return null;
  // A cut has no thickness along X, so borrow a direction from the axis itself.
  const points = ends.map((point) => new THREE.Vector2(
    canvas.left + (point.x + 1) / 2 * canvas.width,
    canvas.top + (1 - point.y) / 2 * canvas.height
  ));
  if (points[0]!.distanceTo(points[1]!) >= 1) return points;
  const center = interactionDisplayPoint(bounds.getCenter(new THREE.Vector3()));
  const direction = projectWorldResizeAxis(center, axis, 1, interactionDisplayScale())?.screenDirection;
  return direction ? [points[0]!, points[0]!.clone().add(direction)] : null;
}

function templateMoveLine(bounds: THREE.Box3, axis: AxisName): DOMPoint[] | null {
  const frame = templateFrame();
  const matrix = templateDrawing()?.getScreenCTM();
  if (!frame || !matrix) return null;
  const onlyCuts = [...selected].every((id) => boxes.get(id)?.kind === "cut");
  const { min, max } = bounds;
  const top = sheetPointFromWorld({ x: onlyCuts ? min.x : frame.baseX, y: min.y, z: max.z }, frame);
  const bottom = sheetPointFromWorld({ x: max.x, y: max.y, z: onlyCuts ? min.z : frame.baseZ }, frame);
  const across = (top.across + bottom.across) / 2;
  const down = (top.down + bottom.down) / 2;
  const ends = axis === "y"
    ? [{ across: top.across, down }, { across: bottom.across, down }]
    : [{ across, down: top.down }, { across, down: bottom.down }];
  return ends.map((end) => {
    const local = templateFromSheetPoint(end, frame);
    return new DOMPoint(local.x, local.y).matrixTransform(matrix);
  });
}

function projectTemplateAxis(axis: AxisName, sign: -1 | 1): FaceResizeState["projectedAxis"] | null {
  const svg = templateDrawing()?.ownerSVGElement;
  const svgBounds = svg?.getBoundingClientRect();
  const viewBox = svg?.viewBox.baseVal;
  const inputScale = latestEngineResult?.inputScale;
  if (!svgBounds || !viewBox || !inputScale || svgBounds.width <= 0 || svgBounds.height <= 0) return null;
  const templateUnitsPerPixel = templateUnitsPerRenderedPixel(
    svgBounds.width,
    svgBounds.height,
    viewBox.width,
    viewBox.height
  );
  if (templateUnitsPerPixel <= 0) return null;
  const direction = TEMPLATE_AXIS_DIRECTION[axis];
  return {
    axis,
    sign,
    screenDirection: new THREE.Vector2(direction.x, direction.y),
    pixelsPerWorldUnit: Math.max(0.001, inputScale / templateUnitsPerPixel)
  };
}

function toggleUniformScale(): void {
  const panel = requiredElement<HTMLElement>("uniform-scale-slider-panel");
  if (!panel.hidden) {
    closeUniformScale();
    return;
  }
  if (!canEditPrimarySelection()) return;
  const paperBounds = hostSheet.paperBounds();
  if (!paperBounds) return;
  uniformScaleBaseline = captureUniformScaleBaseline(paperBounds);
  if (!uniformScaleBaseline.members.length) return;
  const slider = requiredElement<HTMLInputElement>("uniform-scale-slider");
  const step = snapEnabled ? 2.5 : 1;
  slider.step = String(step);
  slider.value = "100";
  slider.min = String(uniformScaleMinimumPercent(uniformScaleBaseline, step));
  slider.max = String(uniformScaleMaximumPercent(uniformScaleBaseline, step));
  requiredElement<HTMLOutputElement>("uniform-scale-output").value = "100%";
  panel.hidden = false;
  const toggle = requiredElement<HTMLButtonElement>("uniform-scale-toggle");
  toggle.setAttribute("aria-pressed", "true");
  toggle.setAttribute("aria-label", "Close uniform module scale");
  viewport.dataset.uniformScaleOpen = "true";
  viewport.dataset.uniformScalePercent = "100";
}

function closeUniformScale(): void {
  uniformScalePointerId = null;
  uniformScaleBaseline = null;
  const panel = requiredElement<HTMLElement>("uniform-scale-slider-panel");
  panel.hidden = true;
  const toggle = requiredElement<HTMLButtonElement>("uniform-scale-toggle");
  toggle.setAttribute("aria-pressed", "false");
  toggle.setAttribute("aria-label", "Open uniform module scale");
  viewport.dataset.uniformScaleOpen = "false";
}

function startUniformScaleDrag(event: PointerEvent): void {
  if (uniformScalePointerId !== null || !uniformScaleBaseline) return;
  beginMeshTransformPreview();
  uniformScalePointerId = event.pointerId;
  requiredElement<HTMLElement>("uniform-scale-slider-panel").setPointerCapture(event.pointerId);
  updateUniformScaleFromPointer(event.clientY);
  viewport.dataset.uniformScaleDragging = "true";
  event.preventDefault();
  event.stopPropagation();
}

function updateUniformScaleDrag(event: PointerEvent): void {
  if (uniformScalePointerId !== event.pointerId) return;
  updateUniformScaleFromPointer(event.clientY);
  event.preventDefault();
}

function finishUniformScaleDrag(event: PointerEvent): void {
  if (uniformScalePointerId !== event.pointerId) return;
  const panel = requiredElement<HTMLElement>("uniform-scale-slider-panel");
  if (panel.hasPointerCapture(event.pointerId)) panel.releasePointerCapture(event.pointerId);
  uniformScalePointerId = null;
  clearMeshTransformPreview();
  viewport.dataset.uniformScaleDragging = "false";
  if (viewMode === "kirigami" && resultStale) scheduleKirigamiRegeneration(0);
  event.preventDefault();
}

function updateUniformScaleFromPointer(clientY: number): void {
  const slider = requiredElement<HTMLInputElement>("uniform-scale-slider");
  const bounds = slider.getBoundingClientRect();
  slider.value = String(verticalScaleValue(
    clientY,
    bounds.top,
    bounds.height,
    Number(slider.min),
    Number(slider.max),
    Number(slider.step)
  ));
  slider.dispatchEvent(new Event("input", { bubbles: true }));
}

function applyUniformScale(event: Event): void {
  const baseline = uniformScaleBaseline;
  const slider = event.currentTarget as HTMLInputElement;
  const requestedPercent = Number(slider.value);
  const paperBounds = hostSheet.paperBounds();
  if (!baseline || !paperBounds || !Number.isFinite(requestedPercent)) return;
  const appliedFactor = Math.min(requestedPercent / 100, uniformScaleMaximumFactor(baseline, paperBounds));
  for (const member of baseline.members) {
    if (member.kind === "box") {
      const record = boxes.get(member.id);
      if (!record) continue;
      record.size.copy(member.size).multiplyScalar(appliedFactor);
      record.mesh.scale.copy(record.size);
      record.mesh.position.copy(scaleVectorAboutPivot(member.position, baseline.pivot, appliedFactor));
      if (member.arcade && record.arcade) {
        record.arcade = {
          ...member.arcade,
          pierThickness: member.arcade.pierThickness * appliedFactor,
          topSupportHeight: member.arcade.topSupportHeight * appliedFactor,
          bottomSupportHeight: member.arcade.bottomSupportHeight * appliedFactor
        };
        refreshArcadeVisual(record);
      }
    } else if (member.kind === "cut") {
      const record = boxes.get(member.id);
      if (!record) continue;
      record.size.set(0, member.size.y * appliedFactor, member.size.z * appliedFactor);
      record.mesh.scale.set(1, record.size.y, record.size.z);
      record.mesh.position.copy(scaleVectorAboutPivot(member.position, baseline.pivot, appliedFactor));
      if (member.mullionSize !== undefined) record.mullionSize = member.mullionSize * appliedFactor;
      refreshCutVisual(record);
    } else {
      const module = stairModules.get(member.moduleId);
      if (!module) continue;
      const initialEnvelope = stairEnvelope(member.state);
      const initialCenter = boundsCenter(initialEnvelope);
      const targetCenter = scaleVectorAboutPivot(initialCenter, baseline.pivot, appliedFactor);
      const proposed: StairModuleState = {
        min: { ...member.state.min },
        width: member.state.width * appliedFactor,
        runRise: member.state.runRise * appliedFactor,
        landingLength: (member.state.landingLength ?? 0) * appliedFactor,
        baseHeight: (member.state.baseHeight ?? 0) * appliedFactor,
        stepCount: member.state.stepCount,
        profile: member.state.profile,
        orientationQuarterTurns: member.state.orientationQuarterTurns
      };
      const proposedCenter = boundsCenter(stairEnvelope(proposed));
      for (const axis of AXIS_NAMES) proposed.min[axis] += targetCenter[axis] - proposedCenter[axis];
      Object.assign(module, proposed, { min: { ...proposed.min } });
      applyStairLayout(module);
    }
  }

  const appliedPercent = Number((appliedFactor * 100).toFixed(2));
  slider.value = String(appliedPercent);
  requiredElement<HTMLOutputElement>("uniform-scale-output").value = `${formatNumber(appliedPercent)}%`;
  viewport.dataset.uniformScalePercent = String(appliedPercent);
  markResultStale();
  updateSelectionOutlines();
  syncInspector();
}

function captureUniformScaleBaseline(paperBounds: Bounds3): UniformScaleBaseline {
  const members: UniformScaleBaseline["members"] = [];
  const memberBounds: Bounds3[] = [];
  const seenStairs = new Set<string>();
  selected.forEach((id) => {
    const record = boxes.get(id);
    if (!record) return;
    if (record.moduleId) {
      if (seenStairs.has(record.moduleId)) return;
      const module = stairModules.get(record.moduleId);
      if (!module) return;
      seenStairs.add(module.id);
      const state = stairState(module);
      members.push({ kind: "stair", moduleId: module.id, state });
      memberBounds.push(stairEnvelope(state));
    } else if (record.kind === "cut") {
      const container = cutScaleContainer(record, paperBounds);
      members.push({
        kind: "cut",
        id,
        size: record.size.clone(),
        position: record.mesh.position.clone(),
        cutPattern: record.cutPattern ?? "door",
        mullionSize: record.mullionSize,
        containerBounds: container?.bounds,
        containerScalesWithSelection: Boolean(container?.ids.length && container.ids.every((targetId) => selected.has(targetId)))
      });
      memberBounds.push(recordBounds(record));
    } else {
      members.push({
        kind: "box",
        id,
        size: record.size.clone(),
        position: record.mesh.position.clone(),
        quaternion: record.mesh.quaternion.clone(),
        arcade: record.arcade ? { ...record.arcade } : undefined
      });
      memberBounds.push(recordBounds(record));
    }
  });
  const bounds = unionBounds(memberBounds);
  const anchor = uniformScaleAnchor(bounds, paperBounds);
  const pivot = new THREE.Vector3().copy(scalePivot(bounds, anchor));
  return {
    members,
    bounds: {
      min: new THREE.Vector3(bounds.min.x, bounds.min.y, bounds.min.z),
      max: new THREE.Vector3(bounds.max.x, bounds.max.y, bounds.max.z)
    },
    anchor,
    pivot
  };
}

function stairState(module: StairModule): StairModuleState {
  return {
    min: { ...module.min }, width: module.width, runRise: module.runRise,
    landingLength: module.landingLength, baseHeight: module.baseHeight,
    stepCount: module.stepCount, profile: module.profile,
    orientationQuarterTurns: module.orientationQuarterTurns
  };
}

function recordBounds(record: BoxRecord): Bounds3 {
  if (record.kind === "cut") return {
    min: new THREE.Vector3(record.mesh.position.x, record.mesh.position.y - record.size.y / 2, record.mesh.position.z - record.size.z / 2),
    max: new THREE.Vector3(record.mesh.position.x, record.mesh.position.y + record.size.y / 2, record.mesh.position.z + record.size.z / 2)
  };
  return orientedBoxBounds({ position: record.mesh.position, size: record.size }, record.mesh.quaternion);
}

function cutScaleContainer(
  record: BoxRecord,
  paperBounds: Bounds3
): { bounds: { min: THREE.Vector3; max: THREE.Vector3 }; ids: string[] } | null {
  const tolerance = Math.max(1e-6, (paperBounds.max.x - paperBounds.min.x) * 1e-6);
  if (Math.abs(record.mesh.position.x - paperBounds.min.x) <= tolerance) {
    return {
      bounds: {
        min: new THREE.Vector3(record.mesh.position.x, paperBounds.min.y, paperBounds.min.z),
        max: new THREE.Vector3(record.mesh.position.x, paperBounds.max.y, paperBounds.max.z)
      },
      ids: []
    };
  }
  const candidates = Array.from(boxes.values())
    .filter((candidate) => candidate.kind === "solid")
    .map((candidate) => ({ record: candidate, bounds: recordBounds(candidate) }))
    .filter(({ bounds }) =>
      Math.abs(bounds.max.x - record.mesh.position.x) <= tolerance &&
      record.mesh.position.y >= bounds.min.y - tolerance &&
      record.mesh.position.y <= bounds.max.y + tolerance &&
      record.mesh.position.z >= bounds.min.z - tolerance &&
      record.mesh.position.z <= bounds.max.z + tolerance
    )
    .sort((left, right) =>
      (left.bounds.max.y - left.bounds.min.y) * (left.bounds.max.z - left.bounds.min.z) -
      (right.bounds.max.y - right.bounds.min.y) * (right.bounds.max.z - right.bounds.min.z)
    );
  const target = candidates[0];
  if (!target) return null;
  return {
    bounds: {
      min: new THREE.Vector3(record.mesh.position.x, target.bounds.min.y, target.bounds.min.z),
      max: new THREE.Vector3(record.mesh.position.x, target.bounds.max.y, target.bounds.max.z)
    },
    ids: [target.record.id]
  };
}

function unionBounds(all: Bounds3[]): Bounds3 {
  const min = new THREE.Vector3(Number.POSITIVE_INFINITY, Number.POSITIVE_INFINITY, Number.POSITIVE_INFINITY);
  const max = new THREE.Vector3(Number.NEGATIVE_INFINITY, Number.NEGATIVE_INFINITY, Number.NEGATIVE_INFINITY);
  all.forEach((bounds) => { min.min(bounds.min as THREE.Vector3); max.max(bounds.max as THREE.Vector3); });
  return { min, max };
}

function boundsCenter(bounds: Bounds3): THREE.Vector3 {
  return new THREE.Vector3(
    (bounds.min.x + bounds.max.x) / 2,
    (bounds.min.y + bounds.max.y) / 2,
    (bounds.min.z + bounds.max.z) / 2
  );
}

function scaleVectorAboutPivot(point: THREE.Vector3 | { x: number; y: number; z: number }, pivot: THREE.Vector3, factor: number): THREE.Vector3 {
  return new THREE.Vector3().copy(scalePoint(point, pivot, factor));
}

function uniformScaleAnchor(bounds: Bounds3, paperBounds: Bounds3): UniformScaleAnchor {
  const tolerance = 1e-6;
  return {
    x: Math.abs(bounds.min.x - paperBounds.min.x) <= tolerance
      ? -1
      : Math.abs(bounds.max.x - paperBounds.max.x) <= tolerance ? 1 : 0,
    y: Math.abs(bounds.min.y - paperBounds.min.y) <= tolerance
      ? -1
      : Math.abs(bounds.max.y - paperBounds.max.y) <= tolerance ? 1 : 0,
    z: Math.abs(bounds.min.z - paperBounds.min.z) <= tolerance
      ? -1
      : Math.abs(bounds.max.z - paperBounds.max.z) <= tolerance ? 1 : 0
  };
}

function uniformScaleMinimumPercent(baseline: UniformScaleBaseline, step: number): number {
  const minimumFactor = Math.max(...baseline.members.flatMap((member) => member.kind === "box"
    ? member.size.toArray().map((dimension) => MIN_BOX_SIZE / dimension)
    : member.kind === "cut"
      ? [MIN_BOX_SIZE / member.size.y, MIN_BOX_SIZE / member.size.z]
      : [MIN_BOX_SIZE / member.state.width, MIN_BOX_SIZE / member.state.runRise]
  ));
  return Math.min(100, Math.max(25, Math.ceil(minimumFactor * 100 / step) * step));
}

function uniformScaleMaximumPercent(baseline: UniformScaleBaseline, step: number): number {
  const paperBounds = hostSheet.paperBounds();
  if (!paperBounds) return 100;
  const fittedFactor = uniformScaleMaximumFactor(baseline, paperBounds);
  return Math.max(100, Math.floor(fittedFactor * 100 / step) * step);
}

function uniformScaleMaximumFactor(baseline: UniformScaleBaseline, paperBounds: Bounds3): number {
  let maximum = Math.min(2, maximumScaleFactor(baseline.bounds, baseline.pivot, paperBounds));
  for (const member of baseline.members) {
    if (member.kind !== "cut" || !member.containerBounds || member.containerScalesWithSelection) continue;
    maximum = Math.min(maximum, maximumNonCoveringCutScale({
      center: member.position,
      pivot: baseline.pivot,
      width: member.size.y,
      height: member.size.z,
      pattern: member.cutPattern,
      container: member.containerBounds,
      maximum
    }));
  }
  return maximum;
}

function applyBoundedResize(
  record: BoxRecord,
  initialSize: THREE.Vector3,
  initialPosition: THREE.Vector3,
  proposedSize: THREE.Vector3,
  proposedPosition: THREE.Vector3,
  quaternion: THREE.Quaternion,
  snapAxis?: AxisName,
  /** World axis `snapAxis` lies along, when the record is rotated. */
  worldSnapAxis: AxisName | undefined = snapAxis
): void {
  const paperBounds = hostSheet.paperBounds();
  if (!paperBounds) return;
  const result = constrainResizeToBounds(
    {
      position: { x: initialPosition.x, y: initialPosition.y, z: initialPosition.z },
      size: { x: initialSize.x, y: initialSize.y, z: initialSize.z }
    },
    {
      position: { x: proposedPosition.x, y: proposedPosition.y, z: proposedPosition.z },
      size: { x: proposedSize.x, y: proposedSize.y, z: proposedSize.z }
    },
    { x: quaternion.x, y: quaternion.y, z: quaternion.z, w: quaternion.w },
    paperBounds
  );
  let finalSize = result.state.size;
  let finalPosition = result.state.position;
  const snapGrid = snapEnabled && snapAxis ? hostSheet.currentSnapGrid() : null;
  if (result.constrained && snapGrid && snapAxis && worldSnapAxis) {
    const step = snapGrid.step[worldSnapAxis];
    const proposedDelta = proposedSize[snapAxis] - initialSize[snapAxis];
    if (step > 0 && proposedDelta > 0) {
      const boundedDimension = Math.max(step, Math.floor((result.state.size[snapAxis] + 1e-8) / step) * step);
      const amount = Math.min(1, (boundedDimension - initialSize[snapAxis]) / proposedDelta);
      finalSize = {
        x: THREE.MathUtils.lerp(initialSize.x, proposedSize.x, amount),
        y: THREE.MathUtils.lerp(initialSize.y, proposedSize.y, amount),
        z: THREE.MathUtils.lerp(initialSize.z, proposedSize.z, amount)
      };
      finalPosition = {
        x: THREE.MathUtils.lerp(initialPosition.x, proposedPosition.x, amount),
        y: THREE.MathUtils.lerp(initialPosition.y, proposedPosition.y, amount),
        z: THREE.MathUtils.lerp(initialPosition.z, proposedPosition.z, amount)
      };
    }
  }
  record.size.set(finalSize.x, finalSize.y, finalSize.z);
  record.mesh.scale.copy(record.size);
  record.mesh.position.set(finalPosition.x, finalPosition.y, finalPosition.z);
  refreshCutVisual(record);
  refreshArcadeVisual(record);
  viewport.dataset.resizeConstrained = String(result.constrained);
}

function magnetizedBoxResizeDimension(
  record: BoxRecord,
  initialPosition: THREE.Vector3,
  initialQuaternion: THREE.Quaternion,
  localAxis: AxisName,
  localSign: -1 | 1,
  initialDimension: number,
  proposedDimension: number
): number {
  const snapGrid = hostSheet.currentSnapGrid();
  if (!snapEnabled || !snapGrid) return proposedDimension;
  const localDirection = new THREE.Vector3(
    localAxis === "x" ? 1 : 0,
    localAxis === "y" ? 1 : 0,
    localAxis === "z" ? 1 : 0
  ).applyQuaternion(initialQuaternion);
  const worldAxis = AXIS_NAMES.reduce((largest, candidate) =>
    Math.abs(localDirection[candidate]) > Math.abs(localDirection[largest]) ? candidate : largest
  );
  const direction = (localSign * Math.sign(localDirection[worldAxis] || 1)) as -1 | 1;
  const fixedBoundary = initialPosition[worldAxis] - direction * initialDimension / 2;
  const movingBoundary = fixedBoundary + direction * proposedDimension;
  const snapped = snapMovingBoundaryToNearbyPlane(
    fixedBoundary,
    movingBoundary,
    direction,
    peerModuleBounds(new Set([`box:${record.id}`])),
    worldAxis,
    snapGrid.step[worldAxis] * NEIGHBOR_SNAP_THRESHOLD_STEPS,
    minimumResizeDimension(record, localAxis)
  );
  viewport.dataset.neighborResizeSnapped = String(snapped.snapped);
  viewport.dataset.neighborResizeAxis = snapped.snapped ? worldAxis : "";
  return snapped.dimension;
}

function updateSnapGridDataset(grid: PaperSnapGrid): void {
  viewport.dataset.snapStepX = String(grid.step.x);
  viewport.dataset.snapStepY = String(grid.step.y);
  viewport.dataset.snapStepZ = String(grid.step.z);
  viewport.dataset.snapOriginX = String(grid.origin.x);
  viewport.dataset.snapOriginY = String(grid.origin.y);
  viewport.dataset.snapOriginZ = String(grid.origin.z);
}

function toggleSnapLock(): void {
  closeUniformScale();
  snapEnabled = !snapEnabled;
  const toggle = requiredElement<HTMLButtonElement>("snap-toggle");
  toggle.setAttribute("aria-pressed", String(snapEnabled));
  toggle.setAttribute(
    "aria-label",
    `${snapEnabled ? "Disable" : "Enable"} ${DEFAULT_PAPER_SNAP_PERCENT * 100}% position and scale snapping`
  );
  toggle.title = snapEnabled
    ? `Snapping locked to ${DEFAULT_PAPER_SNAP_PERCENT * 100}% of the fitted sheet`
    : `Enable ${DEFAULT_PAPER_SNAP_PERCENT * 100}% snapping`;
  viewport.dataset.snapLocked = String(snapEnabled);
  if (snapEnabled) {
    snapAllBoxesToPaperGrid();
    updateSelectionOutlines();
    syncInspector();
  }
  markResultStale();
}

function snapAllBoxesToPaperGrid(): void {
  const snapGrid = hostSheet.currentSnapGrid();
  if (!snapGrid) return;
  for (const record of boxes.values()) {
    if (!record.moduleId) snapRecordToPaperGrid(record);
  }
  for (const module of stairModules.values()) {
    const snappedMin = snapPositionToPaperGrid(module.min, snapGrid);
    const swapsPlanAxes = normalizeQuarterTurns(module.orientationQuarterTurns) % 2 === 1;
    const widthStep = swapsPlanAxes ? snapGrid.step.y : snapGrid.step.x;
    const runStep = swapsPlanAxes ? snapGrid.step.x : snapGrid.step.y;
    module.min = { ...snappedMin };
    module.width = Math.max(widthStep, Math.round(module.width / widthStep) * widthStep);
    module.runRise = Math.max(
      module.stepCount * MIN_BOX_SIZE,
      Math.round(module.runRise / snapGrid.step.z) * snapGrid.step.z
    );
    module.landingLength = Math.max(
      0,
      Math.round((module.landingLength ?? 0) / runStep) * runStep
    );
    module.baseHeight = Math.max(
      0,
      Math.round((module.baseHeight ?? 0) / snapGrid.step.z) * snapGrid.step.z
    );
    const bounds = hostSheet.paperBounds();
    if (bounds) constrainStairModulePosition(module, bounds);
    magnetizeStairToPeerPlanes(module, snapGrid, AXIS_NAMES);
    applyStairLayout(module);
  }
  updateSnapGridDataset(snapGrid);
}

function snapRecordToPaperGrid(record: BoxRecord): void {
  const snapGrid = hostSheet.currentSnapGrid();
  if (!snapGrid) return;
  const sizeAxes = record.kind === "cut" ? (["y", "z"] as AxisName[]) : AXIS_NAMES;
  for (const axis of sizeAxes) {
    const snapped = snapSizeToPaperGrid(record.size, snapGrid, [axis]);
    const proposedSize = record.size.clone();
    proposedSize.set(snapped.x, snapped.y, snapped.z);
    proposedSize[axis] = Math.max(minimumResizeDimension(record, axis), proposedSize[axis]);
    applyBoundedResize(
      record,
      record.size.clone(),
      record.mesh.position.clone(),
      proposedSize,
      record.mesh.position.clone(),
      record.mesh.quaternion.clone(),
      axis
    );
  }
  const snappedPosition = snapPositionToPaperGrid(record.mesh.position, snapGrid);
  record.mesh.position.set(snappedPosition.x, snappedPosition.y, snappedPosition.z);
  constrainRecordToPaper(record);
  magnetizeRecordToPeerPlanes(record, snapGrid, AXIS_NAMES);
  constrainRecordToPaper(record);
}

function findInteractiveFace(clientX: number, clientY: number): ResizeFaceHandle | null {
  return viewMode === "mesh"
    ? findHoveredFace(clientX, clientY)
    : findKirigamiHoveredFace(clientX, clientY);
}

function findKirigamiHoveredFace(clientX: number, clientY: number): ResizeFaceHandle | null {
  const bounds = renderer.domElement.getBoundingClientRect();
  const cutEdge = findKirigamiHoveredCutEdge(clientX, clientY, bounds);
  if (cutEdge) return cutEdge;
  pointer.x = ((clientX - bounds.left) / bounds.width) * 2 - 1;
  pointer.y = -((clientY - bounds.top) / bounds.height) * 2 + 1;
  raycaster.setFromCamera(pointer, camera);
  const prioritySourceId = kirigamiInteractionView.sourceIdAtRaycaster(raycaster);
  if (prioritySourceId && boxes.get(prioritySourceId)?.kind === "cut") return null;
  const hit = kirigamiInteractionView.hitTest(raycaster);
  const record = hit ? boxes.get(hit.sourceId) : undefined;
  if (!hit || !record || record.kind !== "solid") return null;
  const axis = dominantAxis(hit.worldNormal);
  const module = record.moduleId ? stairModules.get(record.moduleId) : undefined;
  const moduleVisual = module ? stairVisuals.get(module.id) : undefined;
  const semanticNormal = module
    ? hit.worldNormal.clone().applyQuaternion(
        moduleVisual?.mesh.quaternion.clone().invert() ?? new THREE.Quaternion()
      )
    : hit.worldNormal.clone().applyQuaternion(record.mesh.quaternion.clone().invert());
  const highlightKey = module
    ? classifyStairLocalFace(semanticNormal)
    : classifyBoxLocalFace(semanticNormal);
  const role = module
    ? highlightKey.startsWith("side:")
      ? "side"
      : highlightKey as StairFaceRole
    : "boundary";
  const sign = hit.worldNormal[axis] >= 0 ? 1 : -1;
  return {
    axis,
    completionAnchor: frontCompletionAnchor(record, axis, sign),
    completionHighlightKey: hit.highlightKey,
    highlightKey,
    key: `${record.moduleId ?? record.id}:${highlightKey}`,
    record,
    role,
    sign,
    worldPoint: hit.worldPoint
  };
}

/**
 * A front face is shown filled back to the wall, so resizing it measures from
 * the wall, as the mesh view does. Arcades are not filled in the mesh view.
 */
function frontCompletionAnchor(record: BoxRecord, axis: AxisName, sign: -1 | 1): number | undefined {
  if (axis !== "x" || sign < 0 || record.solidPattern === "arcade") return undefined;
  return hostSheet.frame?.baseX;
}

function findKirigamiHoveredCutEdge(
  clientX: number,
  clientY: number,
  bounds: DOMRect
): ResizeFaceHandle | null {
  const pointerPosition = new THREE.Vector2(clientX - bounds.left, clientY - bounds.top);
  let closest: { distance: number; handle: ResizeFaceHandle } | null = null;
  for (const cutter of boxes.values()) {
    if (cutter.kind !== "cut") continue;
    for (const definition of cutEdgeDefinitions(cutter)) {
      const startWorld = kirigamiInteractionView.worldPoint(
        cutter.id,
        new THREE.Vector3(...definition.start)
      );
      const endWorld = kirigamiInteractionView.worldPoint(
        cutter.id,
        new THREE.Vector3(...definition.end)
      );
      if (!startWorld || !endWorld) continue;
      const startNdc = startWorld.clone().project(camera);
      const endNdc = endWorld.clone().project(camera);
      const startScreen = ndcToCanvas(startNdc, bounds);
      const endScreen = ndcToCanvas(endNdc, bounds);
      const distance = pointToSegmentDistance(pointerPosition, startScreen, endScreen);
      if (distance > CUT_EDGE_HIT_RADIUS || (closest && distance >= closest.distance)) continue;
      closest = {
        distance,
        handle: cutEdgeHandle(cutter, definition, startWorld.clone().add(endWorld).multiplyScalar(0.5))
      };
    }
  }
  return closest?.handle ?? null;
}

function findHoveredFace(clientX: number, clientY: number): ResizeFaceHandle | null {
  const bounds = renderer.domElement.getBoundingClientRect();
  const cutEdge = findHoveredCutEdge(clientX, clientY, bounds);
  if (cutEdge) return cutEdge;
  if (findCutAtPointer(clientX, clientY, bounds)) return null;
  pointer.x = ((clientX - bounds.left) / bounds.width) * 2 - 1;
  pointer.y = -((clientY - bounds.top) / bounds.height) * 2 + 1;
  raycaster.setFromCamera(pointer, camera);
  const completionHit = projectionSupportView.hitTest(raycaster);
  const completionRecord = completionHit ? boxes.get(completionHit.sourceId) : undefined;
  if (completionHit && completionRecord?.kind === "solid") {
    const axis = dominantAxis(completionHit.worldNormal);
    const sign = completionHit.worldNormal[axis] >= 0 ? 1 : -1;
    const frame = hostSheet.frame;
    const completionAnchor = frame && axis === "x" ? frame.baseX : undefined;
    if (completionAnchor !== undefined
      && sign < 0
      && Math.abs(completionHit.worldPoint[axis] - completionAnchor) < 1e-4) return null;
    if (completionRecord.moduleId) {
      const visual = stairVisuals.get(completionRecord.moduleId);
      const localNormal = visual
        ? completionHit.worldNormal.clone().applyQuaternion(visual.mesh.quaternion.clone().invert())
        : completionHit.worldNormal.clone();
      const highlightKey = classifyStairLocalFace(localNormal);
      return {
        axis,
        completionAnchor,
        completionHighlightKey: completionHit.highlightKey,
        highlightKey,
        key: `${completionRecord.moduleId}:${highlightKey}`,
        record: completionRecord,
        role: highlightKey.startsWith("side:") ? "side" : highlightKey as StairFaceRole,
        sign,
        worldPoint: completionHit.worldPoint
      };
    }
    const localNormal = completionHit.worldNormal.clone()
      .applyQuaternion(completionRecord.mesh.quaternion.clone().invert());
    const highlightKey = classifyBoxLocalFace(localNormal);
    return {
      axis,
      completionAnchor,
      completionHighlightKey: completionHit.highlightKey,
      highlightKey,
      key: `${completionRecord.id}:${highlightKey}`,
      record: completionRecord,
      role: "boundary",
      sign,
      worldPoint: completionHit.worldPoint
    };
  }
  const visibleBoxes = Array.from(boxes.values()).filter((record) => record.kind === "solid" && !record.moduleId);
  const boxByUuid = new Map(visibleBoxes.map((record) => [record.mesh.uuid, record]));
  const stairByUuid = new Map(Array.from(stairVisuals.entries()).map(([moduleId, visual]) => [
    visual.mesh.uuid,
    moduleId
  ]));
  const intersections = raycaster.intersectObjects([
    ...visibleBoxes.map((record) => record.mesh),
    ...Array.from(stairVisuals.values(), (visual) => visual.mesh)
  ], false);
  for (const hit of intersections) {
    if (!hit.face) continue;
    const localNormal = hit.face.normal.clone();
    const worldNormal = localNormal.clone().transformDirection(hit.object.matrixWorld);
    const axis = dominantAxis(worldNormal);
    const sign = worldNormal[axis] >= 0 ? 1 : -1;
    const box = boxByUuid.get(hit.object.uuid);
    if (box) {
      if (box.solidPattern === "arcade") {
        const localPoint = box.mesh.worldToLocal(hit.point.clone());
        const boundaryCoordinate = localPoint[dominantAxis(localNormal)];
        if (Math.abs(boundaryCoordinate) < 0.49) return null;
      }
      const highlightKey = classifyBoxLocalFace(localNormal);
      return {
        key: `${box.id}:${highlightKey}`,
        record: box,
        role: "boundary",
        highlightKey,
        axis,
        sign,
        worldPoint: hit.point.clone()
      };
    }
    const moduleId = stairByUuid.get(hit.object.uuid);
    const module = moduleId ? stairModules.get(moduleId) : undefined;
    const record = module?.boxIds[0] ? boxes.get(module.boxIds[0]) : undefined;
    if (!module || !record) continue;
    const highlightKey = classifyStairLocalFace(localNormal);
    const role = highlightKey.startsWith("side:") ? "side" : highlightKey as StairFaceRole;
    return {
      key: `${module.id}:${highlightKey}`,
      record,
      role,
      highlightKey,
      axis,
      sign,
      worldPoint: hit.point.clone()
    };
  }
  return null;
}

function findCutAtPointer(clientX: number, clientY: number, bounds: DOMRect): BoxRecord | null {
  pointer.x = ((clientX - bounds.left) / bounds.width) * 2 - 1;
  pointer.y = -((clientY - bounds.top) / bounds.height) * 2 + 1;
  raycaster.setFromCamera(pointer, camera);
  const cuts = Array.from(boxes.values()).filter((record) => record.kind === "cut");
  const byUuid = new Map(cuts.map((record) => [record.mesh.uuid, record]));
  const hit = raycaster.intersectObjects(cuts.map((record) => record.mesh), false)[0];
  return hit ? byUuid.get(hit.object.uuid) ?? null : null;
}

function findHoveredCutEdge(
  clientX: number,
  clientY: number,
  bounds: DOMRect
): ResizeFaceHandle | null {
  const pointerPosition = new THREE.Vector2(clientX - bounds.left, clientY - bounds.top);
  let closest: { distance: number; handle: ResizeFaceHandle } | null = null;
  for (const cutter of boxes.values()) {
    if (cutter.kind !== "cut") continue;
    cutter.mesh.updateWorldMatrix(true, true);
    for (const definition of cutEdgeDefinitions(cutter)) {
      const startWorld = new THREE.Vector3(...definition.start).applyMatrix4(cutter.mesh.matrixWorld);
      const endWorld = new THREE.Vector3(...definition.end).applyMatrix4(cutter.mesh.matrixWorld);
      const startNdc = startWorld.clone().project(camera);
      const endNdc = endWorld.clone().project(camera);
      if (
        (startNdc.z < -1 && endNdc.z < -1) ||
        (startNdc.z > 1 && endNdc.z > 1)
      ) continue;
      const startScreen = ndcToCanvas(startNdc, bounds);
      const endScreen = ndcToCanvas(endNdc, bounds);
      const distance = pointToSegmentDistance(pointerPosition, startScreen, endScreen);
      if (distance > CUT_EDGE_HIT_RADIUS || (closest && distance >= closest.distance)) continue;
      closest = {
        distance,
        handle: cutEdgeHandle(cutter, definition, startWorld.clone().add(endWorld).multiplyScalar(0.5))
      };
    }
  }
  return closest?.handle ?? null;
}

interface CutEdgeDefinition {
  segment: number;
  axis: "y" | "z";
  sign: -1 | 1;
  start: readonly [number, number, number];
  end: readonly [number, number, number];
  edgeSegments?: number[];
}

/** The handle every view uses for one edge of an opening. */
function cutEdgeHandle(
  record: BoxRecord,
  definition: CutEdgeDefinition,
  worldPoint: THREE.Vector3
): ResizeFaceHandle {
  return {
    key: `${record.id}:edge:${definition.segment}`,
    record,
    role: "boundary",
    highlightKey: `edge:${definition.segment}`,
    axis: definition.axis,
    sign: definition.sign,
    worldPoint,
    edgeSegment: definition.segment,
    edgeSegments: definition.edgeSegments
  };
}

function cutEdgeDefinitions(record: BoxRecord): CutEdgeDefinition[] {
  if (record.cutPattern !== "arch") return [...RECTANGLE_CUT_EDGE_DEFINITIONS];
  const rise = standardArchRise(record.size.y, record.size.z);
  const springZ = 0.5 - rise / Math.max(record.size.z, MIN_BOX_SIZE);
  const segmentCount = record.edges.geometry.getAttribute("position").count / 2;
  return [
    { segment: 0, axis: "y", sign: -1, start: [0, -0.5, -0.5], end: [0, -0.5, springZ] },
    { segment: 1, axis: "y", sign: 1, start: [0, 0.5, -0.5], end: [0, 0.5, springZ] },
    { segment: 2, axis: "z", sign: -1, start: [0, -0.5, -0.5], end: [0, 0.5, -0.5] },
    {
      segment: 3,
      axis: "z",
      sign: 1,
      start: [0, -0.12, 0.5],
      end: [0, 0.12, 0.5],
      edgeSegments: Array.from({ length: Math.max(0, segmentCount - 3) }, (_, index) => index + 3)
    }
  ];
}

function pointToSegmentDistance(
  point: THREE.Vector2,
  start: THREE.Vector2,
  end: THREE.Vector2
): number {
  const segment = end.clone().sub(start);
  const lengthSquared = segment.lengthSq();
  if (lengthSquared === 0) return point.distanceTo(start);
  const amount = THREE.MathUtils.clamp(
    point.clone().sub(start).dot(segment) / lengthSquared,
    0,
    1
  );
  return point.distanceTo(start.clone().addScaledVector(segment, amount));
}

function ndcToCanvas(point: THREE.Vector3, bounds: DOMRect): THREE.Vector2 {
  return new THREE.Vector2(
    (point.x * 0.5 + 0.5) * bounds.width,
    (-point.y * 0.5 + 0.5) * bounds.height
  );
}

function setHoveredFace(face: ResizeFaceHandle | null): void {
  if (faceResize) return;
  if (hoveredFace?.key === face?.key) return;
  clearFaceHighlights();
  hoveredFace = face;
  viewport.dataset.hoveredFace = face?.key ?? "";
  viewport.dataset.hoveredFaceRole = face?.role ?? "";
  renderer.domElement.style.cursor = face ? "grab" : "";
  orbit.enabled = !face;
  projectionSupportView.setHoveredFace(
    face?.record.id ?? null,
    face?.completionHighlightKey
  );
  if (!face) return;
  if (viewMode === "kirigami") {
    kirigamiInteractionView.setHoveredFace(
      face.record.id,
      face.completionHighlightKey ?? face.highlightKey,
      face.edgeSegments ?? (face.edgeSegment === undefined ? undefined : [face.edgeSegment])
    );
    return;
  }
  if (face.completionHighlightKey) return;
  if (face.record.kind === "cut" && face.edgeSegment !== undefined) {
    setGeometryEdgeColor(
      face.record.edges.geometry,
      new Set(face.edgeSegments ?? [face.edgeSegment]),
      ACTIVE_FACE_COLOR
    );
    face.record.edges.visible = true;
    return;
  }
  const highlight = face.record.moduleId
    ? stairVisuals.get(face.record.moduleId)?.faceHighlights.get(face.highlightKey)
    : face.record.faceHighlights.get(face.highlightKey);
  if (highlight) highlight.visible = true;
}

function clearFaceHighlights(): void {
  projectionSupportView.setHoveredFace(null);
  kirigamiInteractionView.setHoveredFace(null);
  boxes.forEach((record) => record.faceHighlights.forEach((highlight) => {
    highlight.visible = false;
  }));
  stairVisuals.forEach((visual) => visual.faceHighlights.forEach((highlight) => {
    highlight.visible = false;
  }));
  boxes.forEach((record) => {
    if (record.kind === "cut") setGeometryEdgeColor(record.edges.geometry, null);
  });
}

function clearEdgeHighlights(): void {
  clearFaceHighlights();
  for (const record of boxes.values()) {
    const isCopied = copiedSources.some((source) => source.kind !== "stair" && source.id === record.id);
    setGeometryEdgeColor(
      record.edges.geometry,
      null,
      ACTIVE_EDGE_COLOR,
      isCopied ? COPIED_EDGE_COLOR : RESTING_EDGE_COLOR
    );
    record.edges.visible = !record.moduleId;
  }
  for (const [moduleId, visual] of stairVisuals) {
    const isCopied = copiedSources.some((source) => source.kind === "stair" && source.id === moduleId);
    setGeometryEdgeColor(
      visual.edges.geometry,
      null,
      ACTIVE_EDGE_COLOR,
      isCopied ? COPIED_EDGE_COLOR : RESTING_EDGE_COLOR
    );
  }
  viewport.dataset.highlightedEdgeCount = "0";
}

function startFaceResize(event: PointerEvent, face: ResizeFaceHandle): void {
  closeUniformScale();
  if (!selected.has(face.record.id)) selectOnly(face.record.id);
  const projectedAxis = projectFaceResizeAxis(
    face.worldPoint,
    face.axis,
    face.sign,
    interactionDisplayScale()
  );
  if (!projectedAxis) return;
  beginMeshTransformPreview();
  beginFaceResize(event, face, projectedAxis, renderer.domElement);
  renderer.domElement.style.cursor = "grabbing";
  orbit.enabled = false;
}

/** Starts the one resize gesture that the mesh, kirigami, and template views share. */
function beginFaceResize(
  event: PointerEvent,
  face: ResizeFaceHandle,
  projectedAxis: FaceResizeState["projectedAxis"],
  captureTarget: HTMLElement
): void {
  const initialBoundaryDimension = face.completionAnchor === undefined
    ? face.record.size[resizeLocalBoundary(face).axis]
    : new THREE.Box3().setFromObject(face.record.mesh).max[face.axis] - face.completionAnchor;
  faceResize = {
    face,
    pointerId: event.pointerId,
    captureTarget,
    startClient: new THREE.Vector2(event.clientX, event.clientY),
    initialBoundaryDimension,
    initialSize: face.record.size.clone(),
    initialPosition: face.record.mesh.position.clone(),
    initialQuaternion: face.record.mesh.quaternion.clone(),
    projectedAxis,
    stair: face.record.moduleId ? createStairResizeSnapshot(face.record.moduleId) : undefined,
    arcade: face.record.arcade ? { initial: { ...face.record.arcade } } : undefined
  };
  viewport.dataset.resizingFace = face.key;
  captureTarget.setPointerCapture(event.pointerId);
}

/** The record's own axis and side for a world face; they differ when the record is rotated. */
function resizeLocalBoundary(face: ResizeFaceHandle): { axis: AxisName; sign: -1 | 1 } {
  return worldBoundaryToLocal(
    face.axis,
    face.sign,
    THREE.MathUtils.radToDeg(face.record.mesh.rotation.z) / 90
  );
}

function createStairResizeSnapshot(moduleId: string): FaceResizeState["stair"] {
  const module = stairModules.get(moduleId);
  if (!module) return undefined;
  return {
    moduleId,
    initial: {
      min: { ...module.min },
      width: module.width,
      runRise: module.runRise,
      landingLength: module.landingLength,
      baseHeight: module.baseHeight,
      stepCount: module.stepCount,
      profile: module.profile,
      orientationQuarterTurns: module.orientationQuarterTurns
    }
  };
}

function projectFaceResizeAxis(
  worldOrigin: THREE.Vector3,
  axis: AxisName,
  sign: -1 | 1,
  displayScale = 1
): FaceResizeState["projectedAxis"] | null {
  const bounds = renderer.domElement.getBoundingClientRect();
  const worldDirection = new THREE.Vector3(
    axis === "x" ? 1 : 0,
    axis === "y" ? 1 : 0,
    axis === "z" ? 1 : 0
  );
  const semanticSampleDistance = 50;
  const displayedSampleDistance = semanticSampleDistance * displayScale;
  const screenOrigin = ndcToCanvas(worldOrigin.clone().project(camera), bounds);
  const projectedVector = (direction: THREE.Vector3): THREE.Vector2 => ndcToCanvas(
    worldOrigin.clone().addScaledVector(direction, displayedSampleDistance).project(camera),
    bounds
  ).sub(screenOrigin);
  const screenVector = projectedVector(worldDirection);
  const cameraRight = new THREE.Vector3(1, 0, 0).applyQuaternion(camera.quaternion);
  const cameraUp = new THREE.Vector3(0, 1, 0).applyQuaternion(camera.quaternion);
  const screenPlanePixelsPerWorldUnit = Math.max(
    projectedVector(cameraRight).length(),
    projectedVector(cameraUp).length()
  ) / semanticSampleDistance;
  const pixelsPerWorldUnit = stabilizeProjectedScale(
    screenVector.length() / semanticSampleDistance,
    screenPlanePixelsPerWorldUnit,
    0.6,
    MIN_FACE_RESIZE_PIXELS_PER_SEMANTIC_UNIT * displayScale
  );
  if (screenVector.lengthSq() < 1e-6 || pixelsPerWorldUnit < 0.001) return null;
  return {
    axis,
    sign,
    screenDirection: screenVector.normalize(),
    pixelsPerWorldUnit
  };
}

function projectWorldResizeAxis(
  worldOrigin: THREE.Vector3,
  axis: AxisName,
  sign: -1 | 1,
  displayScale = 1
): { axis: AxisName; sign: -1 | 1; screenDirection: THREE.Vector2; pixelsPerWorldUnit: number } | null {
  const bounds = renderer.domElement.getBoundingClientRect();
  const worldDirection = new THREE.Vector3(
    axis === "x" ? 1 : 0,
    axis === "y" ? 1 : 0,
    axis === "z" ? 1 : 0
  );
  const semanticSampleDistance = 50;
  const displayedSampleDistance = semanticSampleDistance * displayScale;
  const screenOrigin = ndcToCanvas(worldOrigin.clone().project(camera), bounds);
  const screenEnd = ndcToCanvas(
    worldOrigin.clone().addScaledVector(worldDirection, displayedSampleDistance).project(camera),
    bounds
  );
  const screenVector = screenEnd.sub(screenOrigin);
  const pixelsPerWorldUnit = screenVector.length() / semanticSampleDistance;
  if (pixelsPerWorldUnit < 0.001) return null;
  return {
    axis,
    sign,
    screenDirection: screenVector.normalize(),
    pixelsPerWorldUnit
  };
}

function updateFaceResize(event: PointerEvent): void {
  const state = faceResize;
  if (!state || event.pointerId !== state.pointerId) return;
  const pointerDelta = new THREE.Vector2(event.clientX, event.clientY).sub(state.startClient);
  if (pointerDelta.lengthSq() < 4) return;
  const projectedAxis = state.projectedAxis;
  viewport.dataset.resizeAxis = projectedAxis.axis;
  const boundaryDelta = pointerDelta.dot(projectedAxis.screenDirection)
    / projectedAxis.pixelsPerWorldUnit;
  if (state.stair) {
    updateStairFaceResize(state.stair, state.face, boundaryDelta);
    markResultStale();
    syncInspector();
    updateSelectionOutlines();
    return;
  }
  const initialDimension = state.initialBoundaryDimension;
  const local = resizeLocalBoundary(state.face);
  const minimumDimension = minimumResizeDimension(state.face.record, local.axis);
  const resize = solveBoundaryResize(
    initialDimension,
    projectedAxis.sign,
    boundaryDelta,
    minimumDimension
  );
  const proposedSize = state.initialSize.clone();
  proposedSize[local.axis] = resize.dimension;
  if (state.arcade && projectedAxis.axis === "y") {
    const arcadeResize = resizeArcadeWidth(
      initialDimension,
      resize.dimension,
      state.arcade.initial,
      snapEnabled,
      MIN_BOX_SIZE
    );
    proposedSize.y = arcadeResize.width;
    state.face.record.arcade = {
      ...state.arcade.initial,
      archCount: arcadeResize.archCount
    };
  } else if (snapEnabled) {
    const snapGrid = hostSheet.currentSnapGrid();
    if (snapGrid) {
      const dimension = resize.dimension;
      proposedSize[local.axis] = snapSizeToPaperGrid(
        { x: dimension, y: dimension, z: dimension },
        snapGrid,
        [projectedAxis.axis]
      )[projectedAxis.axis];
    }
  }
  if (state.arcade && projectedAxis.axis === "z") {
    const supportResize = resizeArcadeSupport(
      initialDimension,
      proposedSize.z,
      projectedAxis.sign,
      state.arcade.initial,
      MIN_BOX_SIZE
    );
    proposedSize.z = supportResize.height;
    state.face.record.arcade = supportResize.parameters;
  }
  proposedSize[local.axis] = Math.max(
    minimumDimension,
    proposedSize[local.axis]
  );
  if (!(state.arcade && projectedAxis.axis === "y")) {
    const measuredCenter = state.initialPosition.clone();
    if (state.face.completionAnchor !== undefined) {
      measuredCenter[projectedAxis.axis] = state.face.completionAnchor + initialDimension / 2;
    }
    proposedSize[local.axis] = magnetizedBoxResizeDimension(
      state.face.record,
      measuredCenter,
      state.initialQuaternion,
      local.axis,
      local.sign,
      initialDimension,
      proposedSize[local.axis]
    );
  }
  const snappedBoundaryDelta = projectedAxis.sign * (
    proposedSize[local.axis] - initialDimension
  );
  const anchoredPosition = state.initialPosition.clone();
  if (state.face.completionAnchor !== undefined) {
    anchoredPosition[projectedAxis.axis] = state.face.completionAnchor
      + proposedSize[local.axis] / 2;
  } else {
    anchoredPosition[projectedAxis.axis] += snappedBoundaryDelta / 2;
  }
  applyBoundedResize(
    state.face.record,
    state.initialSize,
    state.initialPosition,
    proposedSize,
    anchoredPosition,
    state.initialQuaternion,
    local.axis,
    projectedAxis.axis
  );
  if (state.arcade && projectedAxis.axis === "y" && state.face.record.arcade) {
    state.face.record.arcade.pierThickness = Math.min(
      state.face.record.arcade.pierThickness,
      maximumArcadePierThickness(
        state.face.record.size.y,
        state.face.record.arcade.archCount,
        MIN_BOX_SIZE
      )
    );
    refreshArcadeVisual(state.face.record);
  }
  if (state.arcade && projectedAxis.axis === "z" && state.face.record.arcade) {
    state.face.record.arcade = resizeArcadeSupport(
      initialDimension,
      state.face.record.size.z,
      projectedAxis.sign,
      state.arcade.initial,
      MIN_BOX_SIZE
    ).parameters;
    refreshArcadeVisual(state.face.record);
  }
  refreshSelectionOutlineGeometry(state.face.record);
  markResultStale();
  syncInspector();
}

function updateStairFaceResize(
  snapshot: NonNullable<FaceResizeState["stair"]>,
  face: ResizeFaceHandle,
  boundaryDelta: number
): void {
  const module = stairModules.get(snapshot.moduleId);
  const paperBounds = hostSheet.paperBounds();
  if (!module || !paperBounds) return;
  const initial = snapshot.initial;
  const isRoof = initial.profile === "stepped-roof";
  const axis = face.axis;
  const sign = face.sign;
  const initialEnvelope = stairEnvelope(initial);
  const initialDimension = face.completionAnchor !== undefined
    ? initialEnvelope.max[axis] - face.completionAnchor
    : face.role === "side"
    ? initial.width
    : isRoof
      ? axis === "z" ? initial.runRise : initial.runRise * 2
    : face.role === "treads" || face.role === "bottom"
      ? initial.runRise + (initial.baseHeight ?? 0)
      : initial.runRise + (initial.landingLength ?? 0);
  const minimum = face.role === "side"
    ? MIN_BOX_SIZE
    : isRoof
      ? initial.stepCount * MIN_BOX_SIZE * (axis === "z" ? 1 : 2)
      : initial.runRise;
  const resize = solveBoundaryResize(initialDimension, sign, boundaryDelta, minimum);
  let targetDimension = resize.dimension;
  const snapGrid = hostSheet.currentSnapGrid();
  if (snapEnabled && snapGrid) {
    const step = snapGrid.step[axis];
    targetDimension = Math.max(step, Math.round(targetDimension / step) * step);
  }

  let proposed = face.completionAnchor !== undefined
    ? resizeStairWorldBoundaryFromAnchor(initial, axis, face.completionAnchor, targetDimension)
    : !isRoof && (face.role === "treads" || face.role === "bottom")
    ? resizeStairBaseWorldBoundary(initial, sign, targetDimension)
    : resizeStairWorldBoundary(initial, axis, sign, targetDimension);
  if (snapEnabled && snapGrid) {
    const proposedEnvelope = stairEnvelope(proposed);
    const fixedBoundary = face.completionAnchor
      ?? (sign > 0 ? initialEnvelope.min[axis] : initialEnvelope.max[axis]);
    const movingBoundary = sign > 0 ? proposedEnvelope.max[axis] : proposedEnvelope.min[axis];
    const magnetic = snapMovingBoundaryToNearbyPlane(
      fixedBoundary,
      movingBoundary,
      sign,
      peerModuleBounds(new Set([`stair:${module.id}`])),
      axis,
      snapGrid.step[axis] * NEIGHBOR_SNAP_THRESHOLD_STEPS,
      minimum
    );
    if (magnetic.snapped) {
      targetDimension = magnetic.dimension;
      proposed = face.completionAnchor !== undefined
        ? resizeStairWorldBoundaryFromAnchor(initial, axis, face.completionAnchor, targetDimension)
        : !isRoof && (face.role === "treads" || face.role === "bottom")
        ? resizeStairBaseWorldBoundary(initial, sign, targetDimension)
        : resizeStairWorldBoundary(initial, axis, sign, targetDimension);
    }
    viewport.dataset.neighborResizeSnapped = String(magnetic.snapped);
    viewport.dataset.neighborResizeAxis = magnetic.snapped ? axis : "";
  }
  const fitted = fitStairStateToPaper(initial, proposed, paperBounds);
  module.min = { ...fitted.min };
  module.width = fitted.width;
  module.runRise = fitted.runRise;
  module.landingLength = fitted.landingLength;
  module.baseHeight = fitted.baseHeight;
  applyStairLayout(module);
}

function fitStairStateToPaper(
  initial: StairModuleState,
  proposed: StairModuleState,
  paperBounds: Bounds3
): StairModuleState {
  if (stairInsideBounds(proposed, paperBounds)) return proposed;
  let lower = 0;
  let upper = 1;
  for (let iteration = 0; iteration < 48; iteration += 1) {
    const amount = (lower + upper) / 2;
    const candidate = interpolateStairState(initial, proposed, amount);
    if (stairInsideBounds(candidate, paperBounds)) lower = amount;
    else upper = amount;
  }
  return interpolateStairState(initial, proposed, lower);
}

function interpolateStairState(
  initial: StairModuleState,
  proposed: StairModuleState,
  amount: number
): StairModuleState {
  const interpolate = (from: number, to: number) => THREE.MathUtils.lerp(from, to, amount);
  return {
    min: {
      x: interpolate(initial.min.x, proposed.min.x),
      y: interpolate(initial.min.y, proposed.min.y),
      z: interpolate(initial.min.z, proposed.min.z)
    },
    width: interpolate(initial.width, proposed.width),
    runRise: interpolate(initial.runRise, proposed.runRise),
    landingLength: interpolate(initial.landingLength ?? 0, proposed.landingLength ?? 0),
    baseHeight: interpolate(initial.baseHeight ?? 0, proposed.baseHeight ?? 0),
    stepCount: initial.stepCount,
    profile: initial.profile,
    orientationQuarterTurns: initial.orientationQuarterTurns
  };
}

function stairInsideBounds(state: StairModuleState, bounds: Bounds3): boolean {
  const envelope = stairEnvelope(state);
  const tolerance = 1e-8;
  return AXIS_NAMES.every((axis) =>
    envelope.min[axis] >= bounds.min[axis] - tolerance &&
    envelope.max[axis] <= bounds.max[axis] + tolerance
  );
}

function finishFaceResize(event: PointerEvent): void {
  const state = faceResize;
  if (!state || event.pointerId !== state.pointerId) return;
  if (state.captureTarget.hasPointerCapture(event.pointerId)) {
    state.captureTarget.releasePointerCapture(event.pointerId);
  }
  faceResize = null;
  clearMeshTransformPreview();
  viewport.dataset.resizingFace = "";
  viewport.dataset.resizeAxis = "";
  renderer.domElement.style.cursor = "";
  orbit.enabled = true;
  clearFaceHighlights();
  hoveredFace = null;
  if (event.type === "pointercancel") restoreFaceResize(state);
  const onTemplate = templateWorkspaceOpen();
  if (onTemplate) setTemplateHover(null);
  else setHoveredFace(findInteractiveFace(event.clientX, event.clientY));
  if ((viewMode === "kirigami" || onTemplate) && resultStale) scheduleKirigamiRegeneration(0);
}

/** Puts a module back as it was when the gesture was canceled by the system. */
function restoreFaceResize(state: FaceResizeState): void {
  if (!resultStale) return;
  const { record } = state.face;
  const module = state.stair ? stairModules.get(state.stair.moduleId) : undefined;
  if (module && state.stair) {
    Object.assign(module, state.stair.initial, { min: { ...state.stair.initial.min } });
    applyStairLayout(module);
  } else {
    record.size.copy(state.initialSize);
    record.mesh.scale.copy(state.initialSize);
    record.mesh.position.copy(state.initialPosition);
    if (state.arcade) record.arcade = { ...state.arcade.initial };
    refreshCutVisual(record);
    refreshArcadeVisual(record);
  }
  refreshSelectionOutlineGeometry(record);
  markResultStale();
  syncInspector();
  updateSelectionOutlines();
}

function selectOnly(id: string): void {
  closeUniformScale();
  selected.clear();
  const record = boxes.get(id);
  const module = record?.moduleId ? stairModules.get(record.moduleId) : undefined;
  if (module) module.boxIds.forEach((boxId) => selected.add(boxId));
  else if (record?.solidPattern === "facade") {
    selected.add(id);
    boxes.forEach((candidate) => {
      if (candidate.facadeParentId === id) selected.add(candidate.id);
    });
  } else selected.add(id);
  primarySelection = id;
  expandedLayerRecordId = module?.boxIds[0] ?? id;
  updateSelection();
}

function clearCurrentSelection(): void {
  closeUniformScale();
  setHoveredFace(null);
  selected.clear();
  primarySelection = null;
  expandedLayerRecordId = null;
  setKirigamiSelectionSource(null);
  clearEdgeHighlights();
  updateSelection();
}

/**
 * What a click that stays still does to the selection: off the design it clears
 * it, and on one of several selected modules it keeps only that one. Dragging
 * instead orbits or resizes, and leaves the selection alone.
 */
function selectionClickAction(event: PointerEvent, target: BoxRecord | "empty" | null): (() => void) | null {
  if (event.button !== 0 || event.shiftKey || !target || selected.size === 0) return null;
  if (target === "empty") return clearCurrentSelection;
  if (!selected.has(target.id) || selectedModuleNames().length < 2) return null;
  return () => selectOnlyInCurrentView(target.id);
}

/** The module under a press in the 3D views, "empty" off the paper and every module, or null. */
function pressedSceneModule(event: PointerEvent): BoxRecord | "empty" | null {
  const canvas = renderer.domElement.getBoundingClientRect();
  const record = findInteractiveFace(event.clientX, event.clientY)?.record
    ?? (viewMode === "mesh" ? findCutAtPointer(event.clientX, event.clientY, canvas) : null);
  if (record) return record;
  const paper = hostSheet.paperBounds();
  const frame = hostSheet.frame;
  if (!paper || !frame) return null;
  pointer.x = (event.clientX - canvas.left) / canvas.width * 2 - 1;
  pointer.y = -(event.clientY - canvas.top) / canvas.height * 2 + 1;
  raycaster.setFromCamera(pointer, camera);
  const ray = raycaster.ray.clone();
  if (viewMode === "kirigami") {
    // The folded view draws the same design moved and scaled; undo that for the ray.
    ray.origin.divideScalar(interactionDisplayScale())
      .add(new THREE.Vector3(frame.baseX, frame.centerY, frame.baseZ));
  }
  const { min, max } = paper;
  const wall = { min, max: { ...max, x: min.x } };
  const ground = { min, max: { ...max, z: min.z } };
  const onDesign = [wall, ground, ...[...boxes.values()].map(recordBounds)].some((bounds) =>
    ray.intersectsBox(new THREE.Box3(
      new THREE.Vector3(bounds.min.x, bounds.min.y, bounds.min.z),
      new THREE.Vector3(bounds.max.x, bounds.max.y, bounds.max.z)
    ).expandByScalar(0.01))
  );
  return onDesign ? null : "empty";
}

function templatePointIsOutsidePaper(event: PointerEvent): boolean {
  const point = templateSheetPoint(event.clientX, event.clientY);
  const frame = templateFrame();
  const paper = hostSheet.paperBounds();
  if (!point || !frame || !paper) return false;
  const top = sheetPointFromWorld({ x: paper.min.x, y: paper.min.y, z: paper.max.z }, frame);
  const bottom = sheetPointFromWorld({ x: paper.max.x, y: paper.max.y, z: paper.min.z }, frame);
  return point.across < top.across || point.across > bottom.across || point.down < top.down || point.down > bottom.down;
}

function selectOnlyInCurrentView(id: string): void {
  if (viewMode === "kirigami") setKirigamiSelectionSource(id);
  selectOnly(id);
}

function setKirigamiSelectionSource(id: string | null): void {
  selectedKirigamiSourceId = id && boxes.has(id) ? id : null;
  viewport.dataset.kirigamiSourceSelection = selectedKirigamiSourceId ?? "";
}

function toggleSelection(id: string): void {
  closeUniformScale();
  const record = boxes.get(id);
  const module = record?.moduleId ? stairModules.get(record.moduleId) : undefined;
  const ids = module?.boxIds ?? (record?.solidPattern === "facade"
    ? [id, ...Array.from(boxes.values())
        .filter((candidate) => candidate.facadeParentId === id)
        .map((candidate) => candidate.id)]
    : [id]);
  const remove = ids.every((boxId) => selected.has(boxId));
  ids.forEach((boxId) => remove ? selected.delete(boxId) : selected.add(boxId));
  primarySelection = selected.has(id) ? id : Array.from(selected).at(-1) ?? null;
  const primaryRecord = primarySelection ? boxes.get(primarySelection) : undefined;
  expandedLayerRecordId = primaryRecord?.moduleId
    ? stairModules.get(primaryRecord.moduleId)?.boxIds[0] ?? primarySelection
    : primarySelection;
  if (viewMode === "kirigami") setKirigamiSelectionSource(primarySelection);
  updateSelection();
}

function updateSelection(): void {
  const canEdit = canEditPrimarySelection();
  if (!canEdit) closeUniformScale();
  updateSelectionOutlines();
  translationGizmo.setVisible(
    viewMode === "mesh" ? Boolean(primarySelection) : canEdit
  );
  requiredElement<HTMLButtonElement>("uniform-scale-toggle").disabled = !canEdit;
  requiredElement<HTMLButtonElement>("snap-toggle").disabled = !canEdit;
  requiredElement<HTMLButtonElement>("duplicate-box").disabled = !canEdit;
  if (viewMode === "kirigami") syncKirigamiInteractionView();
  syncHistoryControls();
  syncInspector();
  updateMetrics();
}

function updateSelectionOutlines(): void {
  outlines.forEach((outline) => {
    outline.parent?.remove(outline);
    disposeSelectionEdgeOutline(outline);
  });
  outlines.clear();
  boxes.forEach((record) => {
    if (!record.moduleId) record.edges.visible = true;
    if (record.kind !== "cut" || !(record.mesh.material instanceof THREE.MeshBasicMaterial)) return;
    record.mesh.material.color.setHex(0xffffff);
    record.mesh.material.opacity = 0;
  });
  kirigamiInteractionView.setSelectedSourceIds(
    viewMode === "kirigami" ? kirigamiSelectedProxySourceIds() : []
  );
  resultRenderer.setSelectedSourceIds(
    viewMode === "kirigami" ? kirigamiSelectedResultSourceIds() : []
  );
  resultRenderer.setTemplateSelectedSourceIds(kirigamiSelectedResultSourceIds());
  if (viewMode !== "mesh") return;
  selected.forEach((id) => {
    const record = boxes.get(id);
    if (!record) return;
    if (record.moduleId) {
      const visual = stairVisuals.get(record.moduleId);
      if (visual) setGeometryEdgeColor(visual.edges.geometry, null);
      return;
    }
    setGeometryEdgeColor(record.edges.geometry, null);
    const outline = new THREE.LineSegments(
      record.kind === "cut"
        ? createRectangleCutEdgeGeometry(record.cutPattern, record.size.y, record.size.z, record.mullionSize)
        : record.solidPattern === "arcade"
          ? record.edges.geometry.clone()
          : createBoxEdgeGeometry(),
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
    outline.computeLineDistances();
    outline.renderOrder = 5;
    addVisibleSelectionEdges(outline);
    record.edges.visible = false;
    record.mesh.add(outline);
    outlines.set(id, outline);
  });
}

function updateSelectionPulse(time: number): void {
  const transforming = directKirigamiInteractionActive() && !templateWorkspaceOpen();
  const color = selectionPulseColor(time, transforming);
  const lineWidth = selectionEdgeWidthForCameraDistance(
    camera.position.distanceTo(orbit.target),
    orbit.minDistance
  );
  viewport.dataset.selectionLineStyle = transforming ? "transform" : "pulse";
  viewport.dataset.selectionLineWidth = lineWidth.toFixed(2);
  projectionSupportView.setSelectionColor(color);
  projectionSupportView.setSelectionWidth(lineWidth);
  projectionSupportView.setTransformPreviewActive(transforming && viewMode === "mesh");
  kirigamiInteractionView.setSelectionColor(color);
  kirigamiInteractionView.setSelectionWidth(lineWidth);
  outlines.forEach((outline, id) => {
    setSelectionEdgeColor(outline, color);
    setSelectionEdgeWidth(outline, lineWidth);
    const record = boxes.get(id);
    const hoveringCutEdge = record?.kind === "cut" && hoveredFace?.record.id === id;
    outline.visible = !hoveringCutEdge;
    if (record) record.edges.visible = hoveringCutEdge;
  });

  const selectedStairs = new Set<string>();
  selected.forEach((id) => {
    const moduleId = boxes.get(id)?.moduleId;
    if (moduleId) selectedStairs.add(moduleId);
  });
  stairVisuals.forEach((visual, moduleId) => {
    const active = selectedStairs.has(moduleId) && viewMode === "mesh";
    setSelectionEdgeColor(visual.selectionEdges, color);
    setSelectionEdgeWidth(visual.selectionEdges, lineWidth);
    visual.edges.visible = !active;
    visual.selectionEdges.visible = active;
  });
}

function clearMeshTransformPreview(): void {
  for (const child of [...meshTransformBaselineGroup.children]) {
    meshTransformBaselineGroup.remove(child);
    if (child instanceof THREE.LineSegments && child.material instanceof THREE.LineDashedMaterial) {
      disposeSelectionEdgeOutline(child);
    }
  }
}

function beginMeshTransformPreview(): void {
  clearMeshTransformPreview();
  if (viewMode !== "mesh" || templateWorkspaceOpen()) return;
  const captured = new Set<string>();
  selected.forEach((id) => {
    const record = boxes.get(id);
    if (!record || record.moduleId || captured.has(record.id)) return;
    if (record.kind === "solid" && record.solidPattern !== "arcade") return;
    captured.add(record.id);
    const baseline = new THREE.LineSegments(
      record.edges.geometry.clone(),
      new THREE.LineDashedMaterial({
        color: RESTING_EDGE_COLOR,
        dashSize: 0.04,
        gapSize: 0.025,
        depthTest: false,
        transparent: true,
        opacity: 0.9
      })
    );
    baseline.computeLineDistances();
    baseline.name = `mesh-transform-baseline:${record.id}`;
    baseline.position.copy(record.mesh.position);
    baseline.quaternion.copy(record.mesh.quaternion);
    baseline.scale.copy(record.mesh.scale);
    baseline.renderOrder = 5;
    addVisibleSelectionEdges(baseline, 1);
    meshTransformBaselineGroup.add(baseline);
  });
}

function syncInspector(): void {
  const record = primarySelection ? boxes.get(primarySelection) : undefined;
  const canEditSemanticBox = canEditPrimarySelection();
  const stair = record?.moduleId ? stairModules.get(record.moduleId) : undefined;
  syncLayerList();
  translationGizmo.setLabel(moveLabel(selectedModuleNames()));
  const controls = document.querySelectorAll<HTMLInputElement>(".inspector input");
  controls.forEach((control) => {
    if (control.id !== "fold-angle") control.disabled = !record || !canEditSemanticBox;
  });
  const stairControls = requiredElement<HTMLElement>("stair-controls");
  stairControls.hidden = !stair;
  const isRoof = stair?.profile === "stepped-roof";
  requiredElement<HTMLElement>("stepped-module-heading").textContent = isRoof ? "roof" : "staircase";
  const isFourPaneWindow = record?.cutPattern === "window-four-pane";
  const windowControls = requiredElement<HTMLElement>("window-controls");
  windowControls.hidden = !isFourPaneWindow;
  requiredElement<HTMLSelectElement>("stair-step-count").disabled = !stair || !canEditSemanticBox;
  requiredElement<HTMLSelectElement>("window-type").disabled = true;
  const panelSpacingInput = requiredElement<HTMLInputElement>("window-panel-spacing");
  panelSpacingInput.disabled = !isFourPaneWindow || !canEditSemanticBox;
  const isArch = record?.kind === "cut" && record.cutPattern === "arch";
  const isArcade = record?.solidPattern === "arcade" && Boolean(record.arcade);
  const archControls = requiredElement<HTMLElement>("arch-controls");
  archControls.hidden = !isArch && !isArcade;
  const archMode = requiredElement<HTMLSelectElement>("arch-mode");
  archMode.disabled = (!isArch && !isArcade) || !canEditSemanticBox;
  archMode.value = isArcade ? "arcade" : "arch";
  const arcadeControls = requiredElement<HTMLElement>("arcade-controls");
  arcadeControls.hidden = !isArcade;
  const arcadeCount = requiredElement<HTMLSelectElement>("arcade-arch-count");
  const arcadePier = requiredElement<HTMLInputElement>("arcade-pier-thickness");
  const arcadeSupports = requiredElement<HTMLSelectElement>("arcade-supports");
  arcadeCount.disabled = !isArcade || !canEditSemanticBox;
  arcadePier.disabled = !isArcade || !canEditSemanticBox;
  arcadeSupports.disabled = !isArcade || !canEditSemanticBox;
  if (record?.arcade) {
    arcadeCount.value = String(record.arcade.archCount);
    arcadePier.max = String(Math.max(
      MIN_BOX_SIZE,
      maximumArcadePierThickness(record.size.y, record.arcade.archCount, MIN_BOX_SIZE)
    ));
    arcadePier.value = formatNumber(record.arcade.pierThickness);
    arcadeSupports.value = record.arcade.supports;
  }
  requiredElement<HTMLButtonElement>("delete-selection").disabled = !record || !canEditSemanticBox;
  viewport.dataset.activeModuleKind = stair
    ? isRoof ? "roof" : "stair"
    : isArcade
      ? "arcade"
      : record?.cutPattern ?? record?.kind ?? "";
  viewport.dataset.activeWindowType = isFourPaneWindow ? "four-panel" : "";
  viewport.dataset.activeStepCount = stair ? String(stair.stepCount) : "";
  viewport.dataset.activeStairUnit = "";
  viewport.dataset.activeStairRunRise = "";
  viewport.dataset.activeStairLanding = "";
  viewport.dataset.activeRoofVariant = "";
  viewport.dataset.activeRoofAngle = "";
  requiredElement<HTMLInputElement>("object-name").value = stair?.name ?? record?.id ?? "No selection";
  if (!record) {
    syncQuarterTurnButtons(0, false);
    return;
  }

  if (record.kind === "cut") {
    const widthInput = document.querySelector<HTMLInputElement>('[data-group="size"] [data-axis="x"]');
    if (widthInput) widthInput.disabled = true;
    setTriplet("size", record.size);
    setTriplet("position", record.mesh.position);
    if (isFourPaneWindow) {
      const maximum = maximumWindowPanelSpacing(record.size.y, record.size.z, MIN_BOX_SIZE);
      const spacing = Math.min(record.mullionSize ?? MIN_BOX_SIZE, maximum);
      panelSpacingInput.min = String(MIN_BOX_SIZE);
      panelSpacingInput.max = String(maximum);
      panelSpacingInput.value = String(spacing);
      requiredElement<HTMLElement>("window-panel-spacing-min").textContent = formatNumber(MIN_BOX_SIZE);
      requiredElement<HTMLElement>("window-panel-spacing-max").textContent = formatNumber(maximum);
      requiredElement<HTMLOutputElement>("window-panel-spacing-output").value = formatNumber(spacing);
    }
    syncQuarterTurnButtons(0, false);
    return;
  }

  if (stair) {
    const envelope = stairEnvelope(stair);
    setTriplet("size", new THREE.Vector3(
      envelope.max.x - envelope.min.x,
      envelope.max.y - envelope.min.y,
      envelope.max.z - envelope.min.z
    ));
    setTriplet("position", new THREE.Vector3(
      (envelope.min.x + envelope.max.x) / 2,
      (envelope.min.y + envelope.max.y) / 2,
      (envelope.min.z + envelope.max.z) / 2
    ));
    syncQuarterTurnButtons(stair.orientationQuarterTurns, canEditSemanticBox);
    const stepInput = requiredElement<HTMLSelectElement>("stair-step-count");
    stepInput.value = String(stair.stepCount);
    requiredElement<HTMLElement>("stair-unit-readout").textContent =
      stair.profile === "stepped-roof"
        ? `${formatNumber(stair.runRise / stair.stepCount)} mm run · ${formatNumber(stair.runRise / stair.stepCount)} mm rise on each side · ${formatNumber(stair.baseHeight ?? 0)} mm base`
        : `${formatNumber(stair.runRise / stair.stepCount)} mm tread · ${formatNumber(stair.runRise / stair.stepCount)} mm riser · ${formatNumber(stair.baseHeight ?? 0)} mm base · ${formatNumber(stair.landingLength ?? 0)} mm back`;
    viewport.dataset.activeStairUnit = String(stair.runRise / stair.stepCount);
    viewport.dataset.activeStairRunRise = String(stair.runRise);
    viewport.dataset.activeStairLanding = String(stair.landingLength ?? 0);
    viewport.dataset.activeStairBase = String(stair.baseHeight ?? 0);
    viewport.dataset.activeRoofVariant = isRoof ? stair.profile! : "";
    return;
  }

  setTriplet("size", record.size);
  setTriplet("position", record.mesh.position);
  syncQuarterTurnButtons(
    normalizeQuarterTurns(THREE.MathUtils.radToDeg(record.mesh.rotation.z) / 90),
    canEditSemanticBox && record.solidPattern !== "arcade" && record.solidPattern !== "facade"
  );
}

function canEditPrimarySelection(): boolean {
  if (!primarySelection) return false;
  if (viewMode === "mesh") return boxes.has(primarySelection);
  return selectedKirigamiSourceId === primarySelection && boxes.has(primarySelection);
}

function syncQuarterTurnButtons(active: QuarterTurn, enabled: boolean): void {
  document.querySelectorAll<HTMLButtonElement>("[data-quarter-turn]").forEach((button) => {
    const pressed = Number(button.dataset.quarterTurn) === active;
    button.setAttribute("aria-pressed", String(pressed));
    button.disabled = !enabled;
  });
  viewport.dataset.activeQuarterTurn = String(active);
}

function applyQuarterTurn(event: Event): void {
  if (!primarySelection || !canEditPrimarySelection()) return;
  closeUniformScale();
  const record = boxes.get(primarySelection);
  const button = event.currentTarget as HTMLButtonElement;
  const quarterTurn = normalizeQuarterTurns(Number(button.dataset.quarterTurn));
  if (!record || record.kind === "cut" || record.solidPattern === "arcade" || record.solidPattern === "facade") return;
  const stair = record.moduleId ? stairModules.get(record.moduleId) : undefined;
  if (stair) {
    stair.orientationQuarterTurns = quarterTurn;
    const bounds = hostSheet.paperBounds();
    if (bounds) constrainStairModulePosition(stair, bounds);
    applyStairLayout(stair);
  } else {
    record.mesh.rotation.set(0, 0, quarterTurn * Math.PI / 2);
    constrainRecordToPaper(record);
  }
  setHoveredFace(null);
  markResultStale();
  if (viewMode === "kirigami") scheduleKirigamiRegeneration(0);
  updateSelectionOutlines();
  syncInspector();
}

function setTriplet(group: string, value: THREE.Vector3): void {
  const values = { x: value.x, y: value.y, z: value.z };
  (Object.keys(values) as Array<keyof typeof values>).forEach((axis) => {
    const input = document.querySelector<HTMLInputElement>(`[data-group="${group}"] [data-axis="${axis}"]`);
    if (input) input.value = formatNumber(values[axis]);
  });
}

function applyInspectorChange(event: Event): void {
  if (!primarySelection) return;
  closeUniformScale();
  const record = boxes.get(primarySelection);
  const input = event.currentTarget as HTMLInputElement;
  const group = input.closest<HTMLElement>("[data-group]")?.dataset.group;
  const axis = input.dataset.axis as "x" | "y" | "z" | undefined;
  const value = Number(input.value);
  if (!record || !group || !axis || !Number.isFinite(value)) return;
  if (record.kind === "cut" && group === "size" && axis === "x") return;
  const stair = record.moduleId ? stairModules.get(record.moduleId) : undefined;
  if (stair) {
    applyStairInspectorChange(stair, group, axis, value);
    markResultStale();
    if (event.type === "change" && viewMode === "kirigami") scheduleKirigamiRegeneration(0);
    updateSelectionOutlines();
    syncInspector();
    return;
  }

  if (group === "size") {
    const proposedSize = record.size.clone();
    const minimumDimension = minimumResizeDimension(record, axis);
    proposedSize[axis] = Math.max(minimumDimension, value);
    if (snapEnabled) {
      const snapGrid = hostSheet.currentSnapGrid();
      if (snapGrid) {
        const snapped = snapSizeToPaperGrid(proposedSize, snapGrid, [axis]);
        proposedSize.set(snapped.x, snapped.y, snapped.z);
      }
    }
    proposedSize[axis] = Math.max(minimumDimension, proposedSize[axis]);
    applyBoundedResize(
      record,
      record.size.clone(),
      record.mesh.position.clone(),
      proposedSize,
      record.mesh.position.clone(),
      record.mesh.quaternion.clone(),
      axis
    );
  } else if (group === "position") {
    record.mesh.position[axis] = value;
    snapPrimarySelection(hostSheet.currentSnapGrid(), [axis]);
  }
  if (group === "position") constrainPrimarySelectionToPaper();
  markResultStale();
  if (event.type === "change" && viewMode === "kirigami") scheduleKirigamiRegeneration(0);
  updateSelectionOutlines();
  syncInspector();
}

function selectKirigamiPanel(clientX: number, clientY: number, additive: boolean): void {
  const bounds = renderer.domElement.getBoundingClientRect();
  pointer.x = ((clientX - bounds.left) / bounds.width) * 2 - 1;
  pointer.y = -((clientY - bounds.top) / bounds.height) * 2 + 1;
  raycaster.setFromCamera(pointer, camera);
  const panelSourceId = resolveEditablePanelSourceId(
    resultRenderer.sourceIdsAtRaycaster(raycaster),
    boxes
  );
  const proxySourceId = kirigamiInteractionView.sourceIdAtRaycaster(raycaster);
  const proxyRecord = proxySourceId ? boxes.get(proxySourceId) : undefined;
  const sourceId = proxyRecord?.kind === "cut"
    ? proxySourceId
    : panelSourceId ?? proxySourceId;
  if (!sourceId) return;
  if (additive) {
    toggleSelection(sourceId);
    return;
  }
  setKirigamiSelectionSource(sourceId);
  selectOnly(sourceId);
  syncKirigamiInteractionView();
  syncInspector();
}

function stairProxyTransform(
  module: StairModuleState & { id: string; boxIds?: string[] },
  sourceId: string,
  frame: NonNullable<typeof hostSheet.frame>,
  scale: number
): KirigamiProxyTransform {
  const landingLength = Math.max(0, module.landingLength ?? 0);
  const baseHeight = Math.max(0, module.baseHeight ?? 0);
  const position = new THREE.Vector3(
    module.min.x + module.width / 2,
    module.min.y + (module.profile === "stepped-roof"
      ? module.runRise
      : (module.runRise + landingLength) / 2),
    module.min.z
  );
  const quaternion = new THREE.Quaternion().setFromEuler(
    new THREE.Euler(0, 0, normalizeQuarterTurns(module.orientationQuarterTurns ?? 0) * Math.PI / 2)
  );
  return toKirigamiProxyTransform(
    sourceId,
    new THREE.Vector3(module.width, module.runRise, module.runRise),
    position,
    quaternion,
    frame,
    scale,
    module.profile === "stepped-roof"
      ? {
          kind: "stepped-roof",
          stepCount: module.stepCount,
          baseRatio: module.runRise > 0 ? baseHeight / module.runRise : 0
        }
      : {
          kind: "stair",
          stepCount: module.stepCount,
          landingRatio: module.runRise > 0 ? landingLength / module.runRise : 0,
          baseRatio: module.runRise > 0 ? baseHeight / module.runRise : 0
        }
  );
}

function withCompletedSurface(
  transform: KirigamiProxyTransform,
  records: BoxRecord[],
  frame: NonNullable<typeof hostSheet.frame>,
  scale: number
): KirigamiProxyTransform {
  const bounds = records.map((record) => {
    record.mesh.updateWorldMatrix(true, false);
    return new THREE.Box3().setFromObject(record.mesh);
  });
  const completed = createCompletedBoxUnionGeometry(bounds, frame.baseX, frame.baseZ);
  const surface = completedSurfacePayload(completed, frame, scale);
  completed.dispose();
  return surface ? { ...transform, ...surface } : transform;
}

function kirigamiSelectedResultSourceIds(): string[] {
  const sourceIds = new Set<string>();
  const seenStairs = new Set<string>();
  selected.forEach((id) => {
    const record = boxes.get(id);
    if (!record || record.kind === "cut") return;
    if (!record.moduleId) {
      sourceIds.add(record.id);
      return;
    }
    if (seenStairs.has(record.moduleId)) return;
    seenStairs.add(record.moduleId);
    stairModules.get(record.moduleId)?.boxIds.forEach((boxId) => sourceIds.add(boxId));
  });
  return [...sourceIds];
}

function kirigamiSelectedProxySourceIds(): string[] {
  const sourceIds = new Set<string>();
  selected.forEach((id) => {
    const record = boxes.get(id);
    if (!record) return;
    if (!record.moduleId) sourceIds.add(record.id);
    else sourceIds.add(stairModules.get(record.moduleId)?.boxIds[0] ?? record.id);
  });
  return [...sourceIds];
}

function syncKirigamiInteractionView(): void {
  const frame = hostSheet.frame;
  const scale = latestEngineResult?.inputScale;
  if (!frame || !scale) {
    kirigamiInteractionView.clear();
    resultRenderer.previewSourceTransform(null);
    return;
  }
  const availableIds = new Set(resultRenderer.availableSourceIds());
  const transforms: KirigamiProxyTransform[] = [];
  const addedStairs = new Set<string>();
  boxes.forEach((record) => {
    if (record.kind === "cut") {
      transforms.push(toKirigamiProxyTransform(
        record.id,
        new THREE.Vector3(1, record.size.y, record.size.z),
        record.mesh.position,
        record.mesh.quaternion,
        frame,
        scale,
        {
          kind: "cut",
          cutPattern: record.cutPattern ?? "door",
          width: record.size.y,
          height: record.size.z,
          mullionSize: record.mullionSize
        }
      ));
      return;
    }
    if (record.moduleId) {
      if (addedStairs.has(record.moduleId)) return;
      const module = stairModules.get(record.moduleId);
      // Steps behind the ridge of a turned roof have no panels of their own.
      if (!module || !module.boxIds.some((id) => availableIds.has(id))) return;
      addedStairs.add(record.moduleId);
      const moduleRecords = module.boxIds
        .map((id) => boxes.get(id))
        .filter((box): box is BoxRecord => box?.kind === "solid");
      transforms.push(withCompletedSurface(
        stairProxyTransform(module, module.boxIds[0]!, frame, scale),
        moduleRecords,
        frame,
        scale
      ));
      return;
    }
    if (!availableIds.has(record.id)) return;
    const transform = toKirigamiProxyTransform(
      record.id,
      record.size,
      record.mesh.position,
      record.mesh.quaternion,
      frame,
      scale,
      record.solidPattern === "arcade" && record.arcade
        ? {
            kind: "arcade",
            width: record.size.y,
            height: record.size.z,
            parameters: { ...record.arcade }
          }
        : { kind: "box" }
    );
    transforms.push(record.solidPattern === "arcade"
      ? transform
      : withCompletedSurface(transform, [record], frame, scale));
  });
  kirigamiInteractionView.sync(transforms);
  kirigamiInteractionView.setSelectedSourceIds(
    viewMode === "kirigami" ? kirigamiSelectedProxySourceIds() : []
  );
  resultRenderer.previewSourceTransform(null);
}

function applyStairInspectorChange(
  module: StairModule,
  group: string,
  axis: AxisName,
  value: number
): void {
  const paperBounds = hostSheet.paperBounds();
  if (!paperBounds) return;
  const initial: StairModuleState = {
    min: { ...module.min },
    width: module.width,
    runRise: module.runRise,
    landingLength: module.landingLength,
    baseHeight: module.baseHeight,
    stepCount: module.stepCount,
    profile: module.profile,
    orientationQuarterTurns: module.orientationQuarterTurns
  };
  if (group === "size") {
    const parameter = stairParameterForWorldAxis(module, axis);
    const minimum = parameter === "width"
      ? MIN_BOX_SIZE
      : parameter === "roof-run"
        ? module.stepCount * MIN_BOX_SIZE * 2
        : parameter === "landing"
          ? module.runRise
          : module.profile === "stepped-roof"
              ? Math.max(0, module.baseHeight ?? 0) + module.stepCount * MIN_BOX_SIZE
            : module.runRise;
    let dimension = Math.max(minimum, value);
    const snapGrid = hostSheet.currentSnapGrid();
    if (snapEnabled && snapGrid) {
      const step = snapGrid.step[axis];
      dimension = Math.max(step, Math.round(dimension / step) * step);
    }
    const center = stairEnvelope(initial);
    const centerPoint = {
      x: (center.min.x + center.max.x) / 2,
      y: (center.min.y + center.max.y) / 2,
      z: (center.min.z + center.max.z) / 2
    };
    const proposed: StairModuleState = {
      ...initial,
      min: { ...initial.min }
    };
    if (parameter === "width") {
      proposed.width = dimension;
      proposed.min.x = centerPoint.x - dimension / 2;
    } else if (parameter === "height") {
      if (module.profile === "stepped-roof") {
        proposed.runRise = Math.max(MIN_BOX_SIZE, dimension - Math.max(0, proposed.baseHeight ?? 0));
      } else {
        proposed.baseHeight = Math.max(0, dimension - proposed.runRise);
      }
      proposed.min.z = centerPoint.z - dimension / 2;
    } else if (parameter === "roof-run") {
      proposed.runRise = dimension / 2;
    } else {
      proposed.landingLength = Math.max(0, dimension - proposed.runRise);
    }
    if (module.profile === "stepped-roof") {
      const proposedCenter = boundsCenter(stairEnvelope(proposed));
      for (const centerAxis of AXIS_NAMES) {
        proposed.min[centerAxis] += centerPoint[centerAxis] - proposedCenter[centerAxis];
      }
    }
    const fitted = fitStairStateToPaper(initial, proposed, paperBounds);
    module.min = { ...fitted.min };
    module.width = fitted.width;
    module.runRise = fitted.runRise;
    module.landingLength = fitted.landingLength;
    module.baseHeight = fitted.baseHeight;
  } else if (group === "position") {
    const envelope = stairEnvelope(initial);
    const center = {
      x: (envelope.min.x + envelope.max.x) / 2,
      y: (envelope.min.y + envelope.max.y) / 2,
      z: (envelope.min.z + envelope.max.z) / 2
    };
    const target = { ...center, [axis]: value };
    const snapGrid = hostSheet.currentSnapGrid();
    const snapped = snapEnabled && snapGrid ? snapPositionToPaperGrid(target, snapGrid, [axis]) : target;
    const delta = snapped[axis] - center[axis];
    module.min[axis] += delta;
    constrainStairModulePosition(module, paperBounds);
    magnetizeStairToPeerPlanes(module, snapGrid, [axis]);
  }
  applyStairLayout(module);
}

function stairParameterForWorldAxis(module: StairModuleState, axis: AxisName): "width" | "landing" | "height" | "roof-run" {
  if (axis === "z") return "height";
  const swapsPlanAxes = normalizeQuarterTurns(module.orientationQuarterTurns ?? 0) % 2 === 1;
  if (module.profile === "stepped-roof") {
    if (axis === "x") return swapsPlanAxes ? "roof-run" : "width";
    return swapsPlanAxes ? "width" : "roof-run";
  }
  if (axis === "x") return swapsPlanAxes ? "landing" : "width";
  return swapsPlanAxes ? "width" : "landing";
}

function applyStairStepCount(): void {
  if (!primarySelection) return;
  const record = boxes.get(primarySelection);
  const module = record?.moduleId ? stairModules.get(record.moduleId) : undefined;
  if (!module) return;
  module.stepCount = clampStepCount(Number(requiredElement<HTMLSelectElement>("stair-step-count").value));
  rebuildStairModule(module);
  selectOnlyInCurrentView(module.boxIds[0]!);
  markResultStale();
  if (viewMode === "kirigami") scheduleKirigamiRegeneration(0);
}

function constrainStairModulePosition(module: StairModule, bounds: Bounds3): void {
  const envelope = stairEnvelope(module);
  const result = constrainPositionToBounds(module.min, envelope, bounds);
  const correction = {
    x: result.position.x - module.min.x,
    y: result.position.y - module.min.y,
    z: result.position.z - module.min.z
  };
  module.min = {
    x: module.min.x + correction.x,
    y: module.min.y + correction.y,
    z: module.min.z + correction.z
  };
}

function duplicateSelection(): void {
  const selectedRecord = primarySelection ? boxes.get(primarySelection) : undefined;
  const sourceModule = selectedRecord?.moduleId ? stairModules.get(selectedRecord.moduleId) : undefined;
  const guide = hostSheet.guide;
  if (sourceModule && guide) {
    const snapGrid = derivePaperSnapGrid(guide);
    const isRoof = sourceModule.profile === "stepped-roof";
    const number = isRoof ? nextRoofNumber++ : nextStairNumber++;
    const copy: StairModule = {
      id: `${isRoof ? "roof" : "stair"}-${String(number).padStart(2, "0")}`,
      name: `${isRoof ? "Roof" : "Stair"} ${String(number).padStart(2, "0")}`,
      boxIds: [],
      stepCount: sourceModule.stepCount,
      profile: sourceModule.profile,
      orientationQuarterTurns: sourceModule.orientationQuarterTurns,
      width: sourceModule.width,
      runRise: sourceModule.runRise,
      landingLength: sourceModule.landingLength,
      baseHeight: sourceModule.baseHeight,
      min: {
        x: sourceModule.min.x + snapGrid.step.x * 2,
        y: sourceModule.min.y + snapGrid.step.y * 2,
        z: sourceModule.min.z
      }
    };
    constrainStairModulePosition(copy, hostSheet.paperBounds()!);
    stairModules.set(copy.id, copy);
    rebuildStairModule(copy);
    selectOnlyInCurrentView(copy.boxIds[0]!);
    markResultStale();
    return;
  }
  if (selectedRecord?.solidPattern === "arcade" && selectedRecord.arcade && guide) {
    const grid = derivePaperSnapGrid(guide);
    const id = nextCutIdentity("arch");
    addArcadeRecord(
      id,
      selectedRecord.size.toArray(),
      selectedRecord.mesh.position.clone().add(new THREE.Vector3(grid.step.x * 2, grid.step.y * 2, 0)).toArray(),
      { ...selectedRecord.arcade }
    );
    selectOnlyInCurrentView(id);
    return;
  }
  if (selectedRecord?.kind === "cut" && guide) {
    const grid = derivePaperSnapGrid(guide);
    const cutPattern = selectedRecord.cutPattern ?? "door";
    const id = nextCutIdentity(cutPattern);
    addRectangleCutRecord(
      id,
      selectedRecord.size.y,
      selectedRecord.size.z,
      selectedRecord.mesh.position.clone().add(new THREE.Vector3(0, grid.step.y * 2, grid.step.z * 2)),
      cutPattern,
      selectedRecord.mullionSize
    );
    selectOnlyInCurrentView(id);
    return;
  }
  const sourceIds = Array.from(selected);
  if (sourceIds.length === 0) return;
  selected.clear();
  sourceIds.forEach((sourceId) => {
    const source = boxes.get(sourceId);
    if (!source) return;
    if (source.kind === "cut") {
      const cutPattern = source.cutPattern ?? "door";
      const id = nextCutIdentity(cutPattern);
      addRectangleCutRecord(
        id,
        source.size.y,
        source.size.z,
        source.mesh.position.clone().add(new THREE.Vector3(0, 40, 40)),
        cutPattern,
        source.mullionSize
      );
      selected.add(id);
      primarySelection = id;
      return;
    }
    if (source.solidPattern === "arcade" && source.arcade) {
      const id = nextCutIdentity("arch");
      const position = source.mesh.position.clone().add(new THREE.Vector3(40, -40, 0));
      addArcadeRecord(id, source.size.toArray(), position.toArray(), { ...source.arcade });
      selected.add(id);
      primarySelection = id;
      return;
    }
    const id = `Box ${String(nextBoxNumber).padStart(2, "0")}`;
    nextBoxNumber += 1;
    const position = source.mesh.position.clone().add(new THREE.Vector3(40, -40, 0));
    addBox(id, source.size.toArray(), position.toArray());
    const copy = boxes.get(id);
    if (copy) copy.mesh.rotation.copy(source.mesh.rotation);
    selected.add(id);
    primarySelection = id;
  });
  expandedLayerRecordId = primarySelection;
  if (viewMode === "kirigami") setKirigamiSelectionSource(primarySelection);
  updateSelection();
}

function applyWindowPanelSpacing(event: Event): void {
  const record = primarySelection ? boxes.get(primarySelection) : undefined;
  if (!record || record.cutPattern !== "window-four-pane" || !canEditPrimarySelection()) return;
  const input = event.currentTarget as HTMLInputElement;
  if (input.value.trim() === "") return;
  const value = Number(input.value);
  if (!Number.isFinite(value)) return;
  const maximum = maximumWindowPanelSpacing(record.size.y, record.size.z, MIN_BOX_SIZE);
  record.mullionSize = THREE.MathUtils.clamp(value, MIN_BOX_SIZE, maximum);
  refreshCutVisual(record);
  markResultStale();
  if (event.type === "change" && viewMode === "kirigami") scheduleKirigamiRegeneration(0);
  syncInspector();
}

function deleteSelection(): void {
  if (hoveredFace && selected.has(hoveredFace.record.id)) setHoveredFace(null);
  const selectedModuleIds = new Set(
    Array.from(selected).flatMap((id) => boxes.get(id)?.moduleId ? [boxes.get(id)!.moduleId!] : [])
  );
  if (copiedSources.some((source) =>
    source.kind === "stair" ? selectedModuleIds.has(source.id) : selected.has(source.id)
  )) {
    copiedSources = [];
    viewport.dataset.copiedSource = "";
  }
  selectedModuleIds.forEach((moduleId) => {
    const module = stairModules.get(moduleId);
    module?.boxIds.forEach(removeBoxRecord);
    removeStairVisual(moduleId);
    stairModules.delete(moduleId);
  });
  Array.from(selected).forEach((id) => removeBoxRecord(id));
  selected.clear();
  primarySelection = null;
  expandedLayerRecordId = null;
  if (viewMode === "kirigami") setKirigamiSelectionSource(null);
  clearEdgeHighlights();
  markResultStale();
  updateSelection();
}

function saveCurrentPreset(): void {
  const guide = hostSheet.guide;
  if (!guide) {
    showResult("Preset not saved", "Add at least one module before saving.", "error");
    return;
  }
  const createdAt = new Date().toISOString();
  const filename = `kirigami-preset-${createdAt.replace(/[:.]/g, "-")}.json`;
  const preset = buildKirigamiModulePreset({
    name: `Kirigami preset ${createdAt.slice(0, 16).replace("T", " ")}`,
    createdAt,
    request: buildKirigamiRequest(),
    snapGrid: derivePaperSnapGrid(guide),
    snapEnabled,
    snapPercentage: DEFAULT_PAPER_SNAP_PERCENT,
    editorState: captureEditorSnapshot()
  });
  const contents = JSON.stringify(preset, null, 2);
  const download = document.createElement("a");
  const url = URL.createObjectURL(new Blob([contents], { type: "application/json" }));
  download.href = url;
  download.download = filename;
  download.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 0);
  diagnostics.setCurrent(preset, "Preset saved");
  viewport.dataset.lastPresetFilename = filename;
  showResult(
    "Preset saved",
    `${boxes.size} module${boxes.size === 1 ? "" : "s"} exported with the engine request and 2.5% grid metadata.`,
    "success"
  );
}

async function loadPresetFile(event: Event): Promise<void> {
  const input = event.currentTarget as HTMLInputElement;
  const file = input.files?.[0];
  input.value = "";
  if (!file) return;
  try {
    const preset = parseKirigamiPreset(JSON.parse(await file.text()) as unknown);
    const snapshot = editorStateFromPreset(preset);
    restoreEditorSnapshot(snapshot);
    editorHistory.reset(captureEditorSnapshot());
    syncHistoryControls();
    if (!applyEmptyKirigamiStateIfNeeded()) {
      const payload = buildKirigamiRequest();
      await runKirigamify(payload, kirigamiRequestSignature(payload));
    }
    diagnostics.setCurrent(preset, "Preset imported");
    showResult(
      "Preset imported",
      `${snapshot.boxes.length + snapshot.stairs.length} semantic module${snapshot.boxes.length + snapshot.stairs.length === 1 ? "" : "s"} restored from ${file.name}.`,
      "success"
    );
  } catch (error) {
    showResult("Preset import failed", error instanceof Error ? error.message : "The selected JSON could not be imported.", "error");
  }
}

function setCricutExportEnabled(enabled: boolean): void {
  requiredElement<HTMLButtonElement>("template-cricut-export").disabled = !enabled;
  requiredElement<HTMLButtonElement>("template-cricut-perforated-export").disabled = !enabled;
}

function downloadCricutSvg(foldLines: "score" | "perforate"): void {
  const currentSignature = kirigamiRequestSignature(buildKirigamiRequest());
  if (
    resultStale ||
    !latestEngineResult ||
    lastSuccessfulRequestSignature !== currentSignature
  ) {
    showResult("Cricut export unavailable", "Generate the latest kirigami template before exporting.", "error");
    return;
  }
  try {
    const perforate = foldLines === "perforate";
    const contents = buildCricutSvg(latestEngineResult.template, { foldLines });
    const createdAt = new Date().toISOString().replace(/[:.]/g, "-");
    const filename = `modufold-cricut-${perforate ? "perforated-" : ""}${createdAt}.svg`;
    const download = document.createElement("a");
    const url = URL.createObjectURL(new Blob([contents], { type: "image/svg+xml" }));
    download.href = url;
    download.download = filename;
    download.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 0);
    viewport.dataset.lastCricutFilename = filename;
    showResult(
      "Cricut SVG saved",
      perforate
        ? "In Design Space, hide A4_GUIDE, keep every other layer Basic Cut, then Attach all layers. Dashes are mountain folds; dots are valley folds."
        : "In Design Space, set A4_GUIDE to Guide, CUT to Basic Cut, SCORE layers to Score, then Attach all layers.",
      "success"
    );
  } catch (error) {
    showResult("Cricut export failed", error instanceof Error ? error.message : "SVG generation failed.", "error");
  }
}

async function copyActiveModuleJson(): Promise<void> {
  const record = primarySelection ? boxes.get(primarySelection) : undefined;
  if (!record) return;
  const module = record.moduleId ? stairModules.get(record.moduleId) : undefined;
  const value = module
    ? {
        kind: module.profile === "stepped-roof" ? "stepped-roof" : "stair",
        id: module.id,
        name: module.name,
        stepCount: module.stepCount,
        orientationQuarterTurns: module.orientationQuarterTurns,
        width: module.width,
        runRise: module.runRise,
        landingLength: module.landingLength ?? 0,
        baseHeight: module.baseHeight ?? 0,
        min: module.min
      }
    : record.solidPattern === "arcade" && record.arcade ? {
        kind: "arcade",
        id: record.id,
        size: record.size.toArray(),
        position: record.mesh.position.toArray(),
        ...record.arcade,
        request: buildKirigamiRequest()
      }
    : record.kind === "cut" ? {
        kind: record.cutPattern ?? "door",
        id: record.id,
        windowType: record.cutPattern === "window-four-pane" ? "four-panel" : undefined,
        size: record.size.toArray(),
        position: record.mesh.position.toArray(),
        mullionSize: record.mullionSize,
        cuts: requestBuilder.toSemanticCuts(record)
      } : {
        kind: "box",
        id: record.id,
        size: record.size.toArray(),
        position: record.mesh.position.toArray(),
        rotationDegrees: THREE.MathUtils.radToDeg(record.mesh.rotation.z)
      };
  const button = requiredElement<HTMLButtonElement>("copy-module-json");
  try {
    await navigator.clipboard.writeText(JSON.stringify(value, null, 2));
    button.textContent = "copied";
    viewport.dataset.copiedModuleJson = module?.id ?? record.id;
    window.setTimeout(() => { button.textContent = "copy json"; }, 1200);
  } catch (error) {
    showResult("Copy failed", error instanceof Error ? error.message : "Clipboard unavailable.", "error");
  }
}

async function runKirigamify(
  payload: KirigamiRequest,
  requestSignature: string
): Promise<KirigamifyOutcome> {
  const solids = payload.solids;
  if (isEmptyKirigamiRequest(payload)) {
    applyEmptyKirigamiState(payload, requestSignature);
    return "applied";
  }

  lastPayload = payload;
  const stillCurrent = () => requestSignature === kirigamiRequestSignature(buildKirigamiRequest());
  diagnostics.setCurrent({ request: lastPayload }, "Request in progress");
  showResult(
    "Kirigamifying",
    `${solids.length} solid${solids.length === 1 ? "" : "s"} and ${payload.cuts?.length ?? 0} opening${payload.cuts?.length === 1 ? "" : "s"} sent to the engine.`,
    "working"
  );

  try {
    const result = await engineClient.submit(payload);
    const engineResult = result.engineResult;
    if (!engineResult) throw new Error("The engine returned no summary.");
    if (!stillCurrent()) {
      viewport.dataset.lastEngineResponse = "superseded";
      viewport.dataset.supersededEngineResponses = String(
        Number(viewport.dataset.supersededEngineResponses ?? 0) + 1
      );
      return "superseded";
    }
    latestEngineResult = engineResult;
    resultRenderer.buildScene(
      engineResult.posedPaperMeshes,
      engineResult.posedSpine,
      engineResult.posedPanelMeshes,
      engineResult.posedHinges
    );
    resultRenderer.setSelectedSourceIds(
      viewMode === "kirigami" ? kirigamiSelectedResultSourceIds() : []
    );
    syncKirigamiInteractionView();
    resultRenderer.renderTemplate(engineResult.template);
    syncTemplateHandles();
    syncViewRepresentationVisibility();
    resultStale = false;
    lastSuccessfulRequestSignature = requestSignature;
    setCricutExportEnabled(true);
    viewport.dataset.lastEngineResponse = "applied";
    diagnostics.setCurrent({
      request: lastPayload,
      response: result
    }, result.requestId ?? "Completed");
    setEngineStatus("done");
    showResult(
      "Kirigamification completed",
      `${engineResult.panels} panels and ${engineResult.hinges} hinges fitted to ${engineResult.paper.format} at ${(engineResult.inputScale * 100).toFixed(1)}%. Pose closed: ${engineResult.poseClosed ? "yes" : "no"}.`,
      "success"
    );
    return "applied";
  } catch (error) {
    restoreCameraView("mesh");
    requiredElement<HTMLElement>("template-preview").dataset.stale = "true";
    requiredElement<HTMLElement>("template-workspace-stage").dataset.stale = "true";
    showResult("Kirigamification failed", error instanceof Error ? error.message : "Request failed.", "error");
    viewport.dataset.lastEngineResponse = "failed";
    return "failed";
  }
}

function syncViewRepresentationVisibility(): void {
  const empty = isEmptyKirigamiRequest(buildKirigamiRequest());
  sourceGroup.visible = viewMode === "mesh";
  kirigamiGroup.visible = viewMode === "kirigami" && !empty;
  kirigamiInteractionGroup.visible = viewMode === "kirigami" && !empty;
  hostSheet.group.visible = viewMode === "mesh" || (viewMode === "kirigami" && empty);
}

function applyEmptyKirigamiState(payload: KirigamiRequest, requestSignature: string): void {
  if (kirigamiRegenerationTimer !== null) window.clearTimeout(kirigamiRegenerationTimer);
  kirigamiRegenerationTimer = null;
  setKirigamiLoading(false);
  lastPayload = payload;
  latestEngineResult = null;
  setCricutExportEnabled(false);
  resultRenderer.clearScene();
  resultRenderer.renderTemplate(createEmptyA4Template());
  kirigamiInteractionView.clear();
  resultStale = false;
  lastSuccessfulRequestSignature = requestSignature;
  viewport.dataset.lastEngineResponse = "empty";
  diagnostics.setCurrent({ request: payload }, "Blank host sheet");
  syncTemplateHandles();
  syncViewRepresentationVisibility();
  showResult("Blank host sheet", "Add an architectural module to generate panels and folds.", "success");
}

function applyEmptyKirigamiStateIfNeeded(): boolean {
  const payload = buildKirigamiRequest();
  if (!isEmptyKirigamiRequest(payload)) return false;
  applyEmptyKirigamiState(payload, kirigamiRequestSignature(payload));
  return true;
}

async function toggleViewMode(): Promise<void> {
  if (engineRequestInFlight) return;
  closeUniformScale();
  saveCameraView(viewMode);
  if (viewMode === "kirigami") {
    syncCameraView("kirigami", "mesh");
    setViewMode("mesh");
    return;
  }

  const payload = buildKirigamiRequest();
  const requestSignature = kirigamiRequestSignature(payload);
  if (isEmptyKirigamiRequest(payload)) {
    applyEmptyKirigamiState(payload, requestSignature);
    syncCameraView("mesh", "kirigami");
    setViewMode("kirigami");
    return;
  }
  const authoredSceneChanged = requestSignature !== lastSuccessfulRequestSignature;
  if (resultStale || authoredSceneChanged || !latestEngineResult) {
    engineRequestInFlight = true;
    const toggle = requiredElement<HTMLButtonElement>("view-mode-toggle");
    toggle.disabled = true;
    toggle.textContent = "WORKING";
    setKirigamiLoading(true);
    let outcome: KirigamifyOutcome = "failed";
    try {
      outcome = await runKirigamify(payload, requestSignature);
    } finally {
      engineRequestInFlight = false;
      toggle.disabled = false;
      setKirigamiLoading(false);
    }
    if (outcome !== "applied") {
      toggle.textContent = "kirigami";
      return;
    }
  }
  syncCameraView("mesh", "kirigami");
  setViewMode("kirigami");
}

function setKirigamiLoading(loading: boolean, label = "generating kirigami"): void {
  const indicator = requiredElement<HTMLElement>("kirigami-loading");
  indicator.hidden = !loading;
  if (loading) {
    const labelElement = indicator.querySelector<HTMLElement>(".kirigami-loading-label");
    if (labelElement) labelElement.textContent = label;
    indicator.setAttribute("aria-label", label);
  }
  indicator.parentElement?.setAttribute("aria-busy", String(loading));
}

function setViewMode(mode: ViewMode): void {
  if (mode !== "mesh") setHoveredFace(null);
  viewMode = mode;
  configureOrbitDistanceLimits(mode);
  root!.dataset.viewMode = mode;
  syncViewRepresentationVisibility();
  const toggle = requiredElement<HTMLButtonElement>("view-mode-toggle");
  toggle.textContent = mode === "mesh" ? "kirigami" : "mesh";
  toggle.setAttribute("aria-label", mode === "mesh" ? "Switch to kirigami view" : "Switch to mesh view");
  toggle.setAttribute("aria-pressed", String(mode === "kirigami"));
  requiredElement<HTMLElement>("viewport").parentElement?.setAttribute("data-view-mode", mode);
  requiredElement<HTMLButtonElement>("duplicate-box").disabled = !canEditPrimarySelection();
  requiredElement<HTMLButtonElement>("snap-toggle").disabled = !canEditPrimarySelection();
  requiredElement<HTMLButtonElement>("uniform-scale-toggle").disabled = !canEditPrimarySelection();
  requiredElement<HTMLElement>("selection-count").textContent = mode === "mesh"
    ? `${selected.size} selected`
    : `${latestEngineResult?.panels ?? 0} generated panels`;
  if (mode === "mesh") {
    if (kirigamiRegenerationTimer !== null) window.clearTimeout(kirigamiRegenerationTimer);
    kirigamiRegenerationTimer = null;
    setKirigamiSelectionSource(null);
    syncKirigamiInteractionView();
    updateSelection();
  } else {
    setKirigamiSelectionSource(primarySelection);
    updateSelection();
  }
  restoreCameraView(mode);
  syncHistoryControls();
}

function openTemplateWorkspace(): void {
  const preview = requiredElement<HTMLButtonElement>("template-preview");
  if (preview.dataset.ready !== "true") return;
  closeUniformScale();
  const workspace = requiredElement<HTMLElement>("template-workspace");
  workspace.hidden = false;
  root!.dataset.templateOpen = "true";
  syncTemplateHandles();
  resultRenderer.setTemplateSelectedSourceIds(kirigamiSelectedResultSourceIds());
  requiredElement<HTMLButtonElement>("template-workspace-close").focus();
  if (resultStale) scheduleKirigamiRegeneration(0);
}

function closeTemplateWorkspace(): void {
  const workspace = requiredElement<HTMLElement>("template-workspace");
  if (workspace.hidden) return;
  workspace.hidden = true;
  root!.dataset.templateOpen = "false";
  requiredElement<HTMLButtonElement>("template-preview").focus();
}

function templateWorkspaceOpen(): boolean {
  return !requiredElement<HTMLElement>("template-workspace").hidden;
}

function selectTemplatePanel(event: Event): void {
  const target = event.target;
  if (!(target instanceof SVGElement)) return;
  const openingId = target.closest<SVGElement>("[data-opening-id]")?.dataset.openingId;
  const panel = target.closest<SVGGraphicsElement>(".template-panel-hit");
  if (!panel && !openingId) return;
  const point = event instanceof MouseEvent ? templateSheetPoint(event.clientX, event.clientY) : null;
  const sourceId = openingId
    ?? (panel && point ? templateRecordAt(panel, point)?.id : undefined)
    ?? (panel ? resolveEditablePanelSourceId(templateSourceIds(panel), boxes) : undefined);
  if (!sourceId) return;
  event.preventDefault();
  if (event instanceof MouseEvent && event.shiftKey) toggleSelection(sourceId);
  else selectFromTemplate(sourceId);
}

function selectFromTemplate(sourceId: string): void {
  if (viewMode === "kirigami") setKirigamiSelectionSource(sourceId);
  selectOnly(sourceId);
}

function templateSourceIds(element: SVGElement): string[] {
  return decodeTemplateSourceIds(element.dataset.sourceIds);
}

/** The rotated group that holds the template drawing; its coordinates are the engine's. */
function templateDrawing(): SVGGElement | null {
  return requiredElement<HTMLElement>("template-workspace-stage").querySelector<SVGGElement>("svg > g");
}

function templateFrame(): TemplateFrame | null {
  const frame = hostSheet.frame;
  const inputScale = latestEngineResult?.inputScale;
  return frame && inputScale ? { baseX: frame.baseX, baseZ: frame.baseZ, centerY: frame.centerY, inputScale } : null;
}

function templateSheetPoint(clientX: number, clientY: number): SheetPoint | null {
  const matrix = templateDrawing()?.getScreenCTM();
  const frame = templateFrame();
  if (!matrix || !frame) return null;
  const local = new DOMPoint(clientX, clientY).matrixTransform(matrix.inverse());
  return sheetPointFromTemplate(local.x, local.y, frame);
}

/** World bounds of a record's whole module, as shown in the inspector. */
function moduleBounds(record: BoxRecord): Bounds3 {
  const module = record.moduleId ? stairModules.get(record.moduleId) : undefined;
  return module ? stairEnvelope(module) : recordBounds(record);
}

function templateSolids(ids: Iterable<string>): TemplateSolid[] {
  return [...ids].flatMap((id): TemplateSolid[] => {
    const record = boxes.get(id);
    if (!record || record.kind === "cut") return [];
    const { min, max } = recordBounds(record);
    return [{ id, min: { x: min.x, y: min.y, z: min.z }, max: { x: max.x, y: max.y, z: max.z } }];
  });
}

/** The module record drawn at a point of a panel. A stair or roof resolves to its first step. */
function templateRecordAt(panel: SVGElement, point: SheetPoint): BoxRecord | null {
  const frame = templateFrame();
  const normalAxis = templatePanelNormalAxis(panel.dataset.panelId ?? "");
  if (!frame || !normalAxis) return null;
  const solids = templateSolids(templateSourceIds(panel));
  const found = templateSolidAtPoint(normalAxis, point, solids, frame);
  const record = found ? boxes.get(found.id) : undefined;
  const module = record?.moduleId ? stairModules.get(record.moduleId) : undefined;
  return (module?.boxIds[0] ? boxes.get(module.boxIds[0]) : record) ?? null;
}

/** Builds the handle the 3D views would use for the same world face of a module. */
function templateFaceHandle(record: BoxRecord, axis: AxisName, sign: -1 | 1): ResizeFaceHandle {
  const module = record.moduleId ? stairModules.get(record.moduleId) : undefined;
  const turns = module
    ? normalizeQuarterTurns(module.orientationQuarterTurns ?? 0)
    : normalizeQuarterTurns(THREE.MathUtils.radToDeg(record.mesh.rotation.z) / 90);
  const local = worldBoundaryToLocal(axis, sign, turns);
  const localNormal = new THREE.Vector3();
  localNormal[local.axis] = local.sign;
  const highlightKey = module ? classifyStairLocalFace(localNormal) : classifyBoxLocalFace(localNormal);
  return {
    axis,
    sign,
    record,
    highlightKey,
    completionAnchor: frontCompletionAnchor(record, axis, sign),
    key: `${record.moduleId ?? record.id}:${highlightKey}`,
    role: !module ? "boundary" : highlightKey.startsWith("side:") ? "side" : highlightKey as StairFaceRole,
    worldPoint: record.mesh.position.clone()
  };
}

/** The front (X) or top (Z) face under a point of a flattened panel. */
function templatePanelHandle(panel: SVGElement, point: SheetPoint): ResizeFaceHandle | null {
  const axis = templatePanelNormalAxis(panel.dataset.panelId ?? "");
  const record = axis ? templateRecordAt(panel, point) : null;
  return axis && record ? templateFaceHandle(record, axis, 1) : null;
}

/**
 * What a template line resizes. Lines down the sheet are Y faces. A line across
 * the sheet stands for its own panel's face, unless another panel continues
 * past it: such a fold belongs to two faces, so the panel under the pointer
 * decides instead.
 */
function templateEdgeHandle(
  edge: SVGLineElement,
  panels: readonly SVGPathElement[],
  frame: TemplateFrame
): ResizeFaceHandle | null {
  const panel = panels.find((candidate) => candidate.dataset.panelId === edge.dataset.panelId);
  if (!panel) return null;
  const x1 = Number(edge.getAttribute("x1"));
  const x2 = Number(edge.getAttribute("x2"));
  const y1 = Number(edge.getAttribute("y1"));
  const y2 = Number(edge.getAttribute("y2"));
  const alongFold = Math.abs(x1 - x2) < 1e-4;
  if (!alongFold && Math.abs(y1 - y2) >= 1e-4) return null;
  const probe = 0.05;
  const x = (x1 + x2) / 2;
  const y = (y1 + y2) / 2;
  const beside = ([-probe, probe] as const).map((offset) =>
    alongFold ? new DOMPoint(x + offset, y) : new DOMPoint(x, y + offset)
  );
  const inside = beside.find((point) => panel.isPointInFill(point));
  const outside = beside.find((point) => point !== inside);
  if (!inside || !outside) return null;
  const insidePoint = sheetPointFromTemplate(inside.x, inside.y, frame);
  if (alongFold) {
    return panels.some((candidate) => candidate.isPointInFill(outside))
      ? null
      : templateHorizontalEdgeHandle(panel, insidePoint, sheetPointFromTemplate(x, y, frame), frame);
  }
  const record = templateRecordAt(panel, insidePoint);
  if (!record) return null;
  const across = sheetPointFromTemplate(x, y, frame).across;
  const module = record.moduleId ? stairModules.get(record.moduleId) : undefined;
  const sign = module
    ? templateStairSideBoundary(
        across,
        stairEnvelope(module),
        module.orientationQuarterTurns ?? 0,
        module.profile === "stepped-roof"
      )
    : templateSideBoundary(across, recordBounds(record));
  return sign ? templateFaceHandle(record, "y", sign) : null;
}

/** Only the outer ends of a panel are handles; the edge of an opening is not. */
function templateHorizontalEdgeHandle(
  panel: SVGElement,
  inside: SheetPoint,
  onEdge: SheetPoint,
  frame: TemplateFrame
): ResizeFaceHandle | null {
  const handle = templatePanelHandle(panel, inside);
  if (!handle) return null;
  const { max } = moduleBounds(handle.record);
  const outer = sheetPointFromWorld(handle.axis === "x"
    ? { x: max.x, y: 0, z: frame.baseZ }
    : { x: frame.baseX, y: 0, z: max.z }, frame).down;
  return Math.abs(outer - onEdge.down) < 0.05 ? handle : null;
}

/**
 * Adds the doors, windows and arches the sheet shows. An opening is a hole in
 * its panel, so it has no element of its own: its area, placed under the
 * panels, selects it, and its edges are the handles the 3D views use.
 */
function syncTemplateOpenings(frame: TemplateFrame | null): void {
  templateOpeningHandles.clear();
  const drawing = templateDrawing();
  if (!drawing) return;
  drawing.querySelectorAll("[data-opening-id]").forEach((element) => element.remove());
  if (!frame) return;
  const solids = templateSolids(boxes.keys());
  for (const record of boxes.values()) {
    if (record.kind !== "cut") continue;
    const bounds = recordBounds(record);
    if (!templateOpeningIsVisible(bounds, solids, frame)) continue;
    const { x } = record.mesh.position;
    const place = (y: number, z: number) => templateFromSheetPoint(sheetPointFromWorld({ x, y, z }, frame), frame);

    const start = place(bounds.max.y, bounds.max.z);
    const end = place(bounds.min.y, bounds.min.z);
    const area = document.createElementNS("http://www.w3.org/2000/svg", "rect");
    area.classList.add("template-opening");
    area.dataset.openingId = record.id;
    area.setAttribute("x", String(start.x));
    area.setAttribute("y", String(start.y));
    area.setAttribute("width", String(end.x - start.x));
    area.setAttribute("height", String(end.y - start.y));
    area.setAttribute("role", "button");
    area.setAttribute("tabindex", "0");
    area.setAttribute("aria-label", `Select ${record.id}`);
    drawing.insertBefore(area, drawing.querySelector(".template-panel-hit-regions"));

    for (const definition of cutEdgeDefinitions(record)) {
      let pen = "M";
      const path = cutEdgePoints(record, definition).map(({ y, z }) => {
        // Look just inside the opening, so a module that only touches the edge does not cover it.
        const inside = {
          x,
          y: THREE.MathUtils.lerp(y, record.mesh.position.y, 0.01),
          z: THREE.MathUtils.lerp(z, record.mesh.position.z, 0.01)
        };
        if (templatePointIsCovered(inside, solids)) {
          pen = "M";
          return "";
        }
        const point = place(y, z);
        const command = `${pen}${point.x} ${point.y}`;
        pen = "L";
        return command;
      }).join("");
      if (!path.includes("L")) continue;
      const edge = document.createElementNS("http://www.w3.org/2000/svg", "path");
      edge.classList.add("template-opening-edge");
      edge.dataset.openingId = record.id;
      edge.setAttribute("d", path);
      edge.setAttribute("aria-hidden", "true");
      edge.style.cursor = definition.axis === "y" ? "ew-resize" : "ns-resize";
      templateOpeningHandles.set(edge, cutEdgeHandle(record, definition, record.mesh.position.clone()));
      drawing.append(edge);
    }
  }
}

/** World Y and Z along one edge of an opening; the top of an arch follows its curve. */
function cutEdgePoints(record: BoxRecord, definition: CutEdgeDefinition): Array<{ y: number; z: number }> {
  const { position } = record.mesh;
  if (record.cutPattern === "arch" && definition.axis === "z" && definition.sign > 0) {
    return layoutArchCurve(record.size.y, record.size.z)
      .map((point) => ({ y: position.y + point.y, z: position.z + point.z }));
  }
  const count = 24;
  return Array.from({ length: count + 1 }, (_, index) => ({
    y: position.y + record.size.y * THREE.MathUtils.lerp(definition.start[1], definition.end[1], index / count),
    z: position.z + record.size.z * THREE.MathUtils.lerp(definition.start[2], definition.end[2], index / count)
  }));
}

/** Marks which lines and panels of the current drawing can be dragged. */
function syncTemplateHandles(): void {
  const stage = requiredElement<HTMLElement>("template-workspace-stage");
  const frame = templateFrame();
  const panels = Array.from(stage.querySelectorAll<SVGPathElement>(".template-panel-hit"));
  templateEdgeHandles.clear();
  stage.querySelectorAll<SVGLineElement>(".template-module-edge").forEach((edge) => {
    const handle = frame ? templateEdgeHandle(edge, panels, frame) : null;
    if (handle) templateEdgeHandles.set(edge, handle);
    edge.dataset.editable = String(Boolean(handle));
    edge.style.cursor = handle ? (handle.axis === "y" ? "ew-resize" : "ns-resize") : "";
  });
  panels.forEach((panel) => { panel.dataset.editableFace = String(Boolean(frame)); });
  syncTemplateOpenings(frame);
  applyTemplateHover();
}

/** Touching modules share a line; the side the pointer is on picks the module. */
function templateEdgeAtPointer(event: PointerEvent, target: SVGLineElement): SVGLineElement {
  const matrix = templateDrawing()?.getScreenCTM();
  if (!matrix) return target;
  const local = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse());
  const stack = document.elementsFromPoint(event.clientX, event.clientY);
  const panelIds = new Set(stack
    .filter((element): element is SVGPathElement =>
      element instanceof SVGPathElement
      && element.classList.contains("template-panel-hit")
      && element.isPointInFill(local))
    .map((panel) => panel.dataset.panelId));
  return stack.find((element): element is SVGLineElement =>
    element instanceof SVGLineElement
    && templateEdgeHandles.has(element)
    && panelIds.has(element.dataset.panelId)
  ) ?? target;
}

function templateHandleAtTarget(event: PointerEvent): ResizeFaceHandle | null {
  const target = event.target;
  const openingHandle = target instanceof SVGPathElement ? templateOpeningHandles.get(target) : undefined;
  if (openingHandle) return openingHandle;
  if (target instanceof SVGLineElement) return templateEdgeHandles.get(templateEdgeAtPointer(event, target)) ?? null;
  if (!(target instanceof SVGPathElement) || !target.classList.contains("template-panel-hit")) return null;
  const point = templateSheetPoint(event.clientX, event.clientY);
  return point ? templatePanelHandle(target, point) : null;
}

function setTemplateHover(handle: ResizeFaceHandle | null): void {
  if (templateHover?.key === handle?.key) return;
  templateHover = handle;
  applyTemplateHover();
}

/** Highlights exactly what the hovered or dragged handle would change. */
function applyTemplateHover(): void {
  const stage = requiredElement<HTMLElement>("template-workspace-stage");
  const drawing = templateDrawing();
  const frame = templateFrame();
  const handle = templateHover;
  stage.querySelectorAll(".template-face-region, .template-face-clip").forEach((element) => element.remove());
  stage.querySelectorAll<SVGLineElement>(".template-module-edge").forEach((edge) => {
    edge.dataset.associatedHover = String(Boolean(handle && templateEdgeHandles.get(edge)?.key === handle.key));
  });
  templateOpeningHandles.forEach((candidate, edge) => {
    edge.dataset.associatedHover = String(candidate.key === handle?.key);
  });
  const sources = handle
    ? new Set(stairModules.get(handle.record.moduleId ?? "")?.boxIds ?? [handle.record.id])
    : new Set<string>();
  stage.querySelectorAll<SVGPathElement>(".template-panel-hit").forEach((panel, index) => {
    const ids = templateSourceIds(panel);
    const shows = Boolean(handle && drawing && frame
      && templatePanelNormalAxis(panel.dataset.panelId ?? "") === handle.axis
      && ids.some((id) => sources.has(id)));
    const whole = shows && ids.every((id) => sources.has(id));
    panel.dataset.associatedHover = String(whole);
    if (!shows || whole || !handle || !drawing || !frame) return;
    // Coplanar neighbors share this panel, so show only the module's own part.
    const { min, max } = moduleBounds(handle.record);
    const near = sheetPointFromWorld(handle.axis === "x"
      ? { x: max.x, y: max.y, z: max.z }
      : { x: frame.baseX, y: max.y, z: max.z }, frame);
    const far = sheetPointFromWorld(handle.axis === "x"
      ? { x: max.x, y: min.y, z: frame.baseZ }
      : { x: max.x, y: min.y, z: max.z }, frame);
    const start = templateFromSheetPoint(near, frame);
    const end = templateFromSheetPoint(far, frame);
    const clip = document.createElementNS("http://www.w3.org/2000/svg", "clipPath");
    clip.id = `template-face-clip-${index}`;
    clip.classList.add("template-face-clip");
    const outline = document.createElementNS("http://www.w3.org/2000/svg", "path");
    outline.setAttribute("d", panel.getAttribute("d") ?? "");
    clip.append(outline);
    const region = document.createElementNS("http://www.w3.org/2000/svg", "rect");
    region.classList.add("template-face-region");
    region.setAttribute("x", String(start.x));
    region.setAttribute("y", String(start.y));
    region.setAttribute("width", String(end.x - start.x));
    region.setAttribute("height", String(end.y - start.y));
    region.setAttribute("clip-path", `url(#${clip.id})`);
    drawing.append(clip, region);
  });
}

function startTemplateFaceResize(event: PointerEvent): void {
  // Shift-click adds to the selection instead of resizing.
  if (event.button !== 0 || event.shiftKey || faceResize) return;
  const handle = templateHandleAtTarget(event);
  const projectedAxis = handle ? projectTemplateAxis(handle.axis, handle.sign) : null;
  if (!handle || !projectedAxis) return;
  closeUniformScale();
  selectFromTemplate(handle.record.id);
  beginFaceResize(event, handle, projectedAxis, requiredElement<HTMLElement>("template-workspace-stage"));
  setTemplateHover(handle);
  event.preventDefault();
}

function updateTemplatePointer(event: PointerEvent): void {
  if (!faceResize) {
    setTemplateHover(templateHandleAtTarget(event));
    return;
  }
  updateFaceResize(event);
  if (resultStale) void refreshLiveTemplate();
  event.preventDefault();
}

/**
 * Redraws the open template from the engine while a gesture runs, so
 * what the user sees is the result itself, not an estimate of it. Only the
 * newest state is drawn. Releasing the pointer regenerates as usual.
 */
async function refreshLiveTemplate(): Promise<void> {
  liveTemplateDirty = true;
  if (liveTemplateBusy) return;
  const stage = requiredElement<HTMLElement>("template-workspace-stage");
  const active = () => templateWorkspaceOpen() && Boolean(faceResize || gizmoTranslation);
  liveTemplateBusy = true;
  stage.dataset.live = "true";
  try {
    while (liveTemplateDirty && active()) {
      liveTemplateDirty = false;
      const payload = buildKirigamiRequest();
      if (isEmptyKirigamiRequest(payload)) break;
      const { engineResult } = await engineClient.submit(payload);
      if (!engineResult || !active()) break;
      resultRenderer.renderTemplate(engineResult.template);
      syncTemplateHandles();
    }
  } catch {
    // The scene cannot be folded at this moment of the drag. Keep the last
    // drawing; regeneration on release reports the reason.
  } finally {
    liveTemplateBusy = false;
    stage.dataset.live = "false";
  }
}

function refreshSelectionOutlineGeometry(record: BoxRecord): void {
  if (record.solidPattern !== "arcade") return;
  const outline = outlines.get(record.id);
  if (!outline) return;
  outline.geometry.dispose();
  outline.geometry = record.edges.geometry.clone();
  outline.computeLineDistances();
}

function captureEditorSnapshot(): EditorSnapshot {
  const authoredBoxes = Array.from(boxes.values())
    .filter((record) => !record.moduleId)
    .map((record) => ({
      id: record.id,
      kind: record.kind,
      size: record.size.toArray() as [number, number, number],
      position: record.mesh.position.toArray() as [number, number, number],
      rotation: [record.mesh.rotation.x, record.mesh.rotation.y, record.mesh.rotation.z] as [number, number, number],
      cutPattern: record.cutPattern,
      mullionSize: record.mullionSize,
      facadeSource: record.facadeSource ? { ...record.facadeSource } : undefined,
      facadeParentId: record.facadeParentId,
      solidPattern: record.solidPattern,
      arcade: record.arcade ? { ...record.arcade } : undefined
    }));
  return {
    boxes: authoredBoxes,
    stairs: Array.from(stairModules.values()).map((module) => ({ id: module.id, name: module.name, state: stairState(module) })),
    selected: Array.from(selected),
    primarySelection,
    expandedLayerRecordId,
    snapEnabled,
    axisOrder: requiredElement<HTMLSelectElement>("axis-order").value,
    foldAngle: requiredElement<HTMLInputElement>("fold-angle").value,
    counters: [nextBoxNumber, nextStairNumber, nextRoofNumber, nextDoorNumber, nextArchNumber, nextWindowNumber, nextFacadeNumber]
  };
}

function interactionDisplayScale(): number {
  return viewMode === "kirigami" ? latestEngineResult?.inputScale ?? 1 : 1;
}

function interactionDisplayPoint(point: THREE.Vector3): THREE.Vector3 {
  if (viewMode !== "kirigami") return point.clone();
  const frame = hostSheet.frame;
  const scale = interactionDisplayScale();
  if (!frame) return point.clone();
  return new THREE.Vector3(
    (point.x - frame.baseX) * scale,
    (point.y - frame.centerY) * scale,
    (point.z - frame.baseZ) * scale
  );
}

function restoreEditorSnapshot(snapshot: EditorSnapshot): void {
  restoringHistory = true;
  closeUniformScale();
  setHoveredFace(null);
  Array.from(stairModules.keys()).forEach(removeStairVisual);
  Array.from(boxes.keys()).forEach(removeBoxRecord);
  stairModules.clear();
  selected.clear();
  snapshot.boxes.forEach((item) => {
    if (item.kind === "cut") {
      addRectangleCutRecord(
        item.id,
        item.size[1],
        item.size[2],
        new THREE.Vector3(...item.position),
        item.cutPattern,
        item.mullionSize,
        item.facadeSource ? { ...item.facadeSource } : undefined,
        item.facadeParentId
      );
      return;
    }
    if (item.solidPattern === "arcade" && item.arcade) {
      addArcadeRecord(
        item.id,
        item.size,
        item.position,
        { ...item.arcade },
        item.facadeSource ? { ...item.facadeSource } : undefined,
        item.facadeParentId
      );
      return;
    }
    addBox(item.id, item.size, item.position, {
      skipSnap: true,
      solidPattern: item.solidPattern === "facade" ? "facade" : undefined,
      facadeSource: item.facadeSource ? { ...item.facadeSource } : undefined
    });
    boxes.get(item.id)?.mesh.rotation.set(...item.rotation);
  });
  snapshot.stairs.forEach((item) => {
    const module: StairModule = {
      id: item.id,
      name: item.name,
      boxIds: [],
      ...item.state,
      min: { ...item.state.min },
      orientationQuarterTurns: normalizeQuarterTurns(item.state.orientationQuarterTurns ?? 0)
    };
    stairModules.set(module.id, module);
    rebuildStairModule(module);
  });
  snapshot.selected.forEach((id) => { if (boxes.has(id)) selected.add(id); });
  primarySelection = snapshot.primarySelection && boxes.has(snapshot.primarySelection) ? snapshot.primarySelection : null;
  expandedLayerRecordId = snapshot.expandedLayerRecordId;
  if (viewMode === "kirigami") setKirigamiSelectionSource(primarySelection);
  snapEnabled = snapshot.snapEnabled;
  viewport.dataset.snapLocked = String(snapEnabled);
  const snapToggle = requiredElement<HTMLButtonElement>("snap-toggle");
  snapToggle.setAttribute("aria-pressed", String(snapEnabled));
  snapToggle.setAttribute("aria-label", `${snapEnabled ? "Disable" : "Enable"} ${DEFAULT_PAPER_SNAP_PERCENT * 100}% position and scale snapping`);
  snapToggle.title = snapEnabled
    ? `Snapping locked to ${DEFAULT_PAPER_SNAP_PERCENT * 100}% of the fitted sheet`
    : `Enable ${DEFAULT_PAPER_SNAP_PERCENT * 100}% snapping`;
  requiredElement<HTMLSelectElement>("axis-order").value = snapshot.axisOrder;
  requiredElement<HTMLInputElement>("fold-angle").value = snapshot.foldAngle;
  [nextBoxNumber, nextStairNumber, nextRoofNumber, nextDoorNumber, nextArchNumber, nextWindowNumber, nextFacadeNumber] = snapshot.counters;
  restoringHistory = false;
  resultStale = true;
  setCricutExportEnabled(false);
  requiredElement<HTMLElement>("template-preview").dataset.stale = "true";
  requiredElement<HTMLElement>("template-workspace-stage").dataset.stale = "true";
  diagnostics.clearCurrent();
  hostSheet.update();
  updateSelection();
  if (!applyEmptyKirigamiStateIfNeeded() && (viewMode === "kirigami" || templateWorkspaceOpen())) {
    scheduleKirigamiRegeneration(0);
  }
}

function scheduleHistoryCommit(): void {
  if (!historyReady || restoringHistory) return;
  if (historyCommitTimer !== null) window.clearTimeout(historyCommitTimer);
  historyCommitTimer = window.setTimeout(flushHistoryCommit, 180);
  syncHistoryControls();
}

function flushHistoryCommit(): void {
  if (historyCommitTimer !== null) window.clearTimeout(historyCommitTimer);
  historyCommitTimer = null;
  if (historyReady && !restoringHistory) editorHistory.commit(captureEditorSnapshot());
  syncHistoryControls();
}

function undoEditorChange(): void {
  flushHistoryCommit();
  const snapshot = editorHistory.undo();
  if (snapshot) restoreEditorSnapshot(snapshot);
  syncHistoryControls();
}

function redoEditorChange(): void {
  flushHistoryCommit();
  const snapshot = editorHistory.redo();
  if (snapshot) restoreEditorSnapshot(snapshot);
  syncHistoryControls();
}

function syncHistoryControls(): void {
  const pending = historyCommitTimer !== null;
  requiredElement<HTMLButtonElement>("undo-change").disabled = !pending && !editorHistory.canUndo();
  requiredElement<HTMLButtonElement>("redo-change").disabled = pending || !editorHistory.canRedo();
}

function markResultStale(): void {
  resultStale = true;
  setCricutExportEnabled(false);
  requiredElement<HTMLElement>("template-preview").dataset.stale = "true";
  requiredElement<HTMLElement>("template-workspace-stage").dataset.stale = "true";
  diagnostics.clearCurrent();
  hostSheet.update();
  scheduleHistoryCommit();
  if (viewMode === "kirigami") {
    syncKirigamiInteractionView();
  }
  if (applyEmptyKirigamiStateIfNeeded()) return;
  if ((viewMode === "kirigami" || templateWorkspaceOpen()) && !directKirigamiInteractionActive()) {
    scheduleKirigamiRegeneration();
  }
}

function directKirigamiInteractionActive(): boolean {
  return Boolean(faceResize || gizmoTranslation || uniformScalePointerId !== null);
}

function scheduleKirigamiRegeneration(
  delayMs = KIRIGAMI_REGENERATION_DEBOUNCE_MS
): void {
  if (kirigamiRegenerationTimer !== null) window.clearTimeout(kirigamiRegenerationTimer);
  kirigamiRegenerationTimer = null;
  if (engineRequestInFlight) return;
  kirigamiRegenerationTimer = window.setTimeout(regenerateKirigamiAfterEdit, delayMs);
}

async function regenerateKirigamiAfterEdit(): Promise<void> {
  kirigamiRegenerationTimer = null;
  if (viewMode !== "kirigami" && !templateWorkspaceOpen()) return;
  if (engineRequestInFlight) return;
  const payload = buildKirigamiRequest();
  const requestSignature = kirigamiRequestSignature(payload);
  if (isEmptyKirigamiRequest(payload)) {
    applyEmptyKirigamiState(payload, requestSignature);
    return;
  }
  const toggle = requiredElement<HTMLButtonElement>("view-mode-toggle");
  const showLoading = viewMode === "kirigami";
  engineRequestInFlight = true;
  toggle.disabled = true;
  toggle.textContent = "WORKING";
  if (showLoading) setKirigamiLoading(true, "updating kirigami");
  const outcome = await runKirigamify(payload, requestSignature);
  engineRequestInFlight = false;
  const latestSignature = kirigamiRequestSignature(buildKirigamiRequest());
  const needsLatestResult = outcome === "superseded" ||
    latestSignature !== requestSignature;
  if (outcome !== "failed" && (viewMode === "kirigami" || templateWorkspaceOpen()) && needsLatestResult) {
    resultStale = true;
    scheduleKirigamiRegeneration(0);
    return;
  }
  if (showLoading) setKirigamiLoading(false);
  toggle.disabled = false;
  toggle.textContent = viewMode === "kirigami" ? "mesh" : "kirigami";
  if (outcome !== "applied" || viewMode !== "kirigami") return;
  resultRenderer.setSelectedSourceIds(kirigamiSelectedResultSourceIds());
}

function syncLayerList(): void {
  const layerList = requiredElement<HTMLElement>("layer-list");
  const properties = requiredElement<HTMLElement>("layer-properties");
  const stash = requiredElement<HTMLElement>("layer-properties-stash");
  const layers: Array<{ recordId: string; label: string }> = [];
  const seenModules = new Set<string>();

  boxes.forEach((record) => {
    if (!record.moduleId) {
      layers.push({ recordId: record.id, label: record.id });
      return;
    }
    if (seenModules.has(record.moduleId)) return;
    const module = stairModules.get(record.moduleId);
    if (!module) return;
    seenModules.add(record.moduleId);
    const recordId = module.boxIds[0];
    if (recordId) layers.push({ recordId, label: module.name });
  });

  if (expandedLayerRecordId && !boxes.has(expandedLayerRecordId)) {
    expandedLayerRecordId = primarySelection;
  }
  properties.remove();
  layerList.replaceChildren();

  layers.forEach((layer) => {
    const record = boxes.get(layer.recordId);
    const primaryRecord = primarySelection ? boxes.get(primarySelection) : undefined;
    const selectedLayer = Boolean(record && (
      record.moduleId
        ? stairModules.get(record.moduleId)?.boxIds.some((boxId) => selected.has(boxId))
        : selected.has(record.id)
    ));
    const active = Boolean(record && primaryRecord && (
      record.id === primaryRecord.id ||
      (record.moduleId && record.moduleId === primaryRecord.moduleId)
    ));
    const expanded = active && expandedLayerRecordId === layer.recordId;
    const row = document.createElement("button");
    row.type = "button";
    row.className = "layer-row";
    row.dataset.recordId = layer.recordId;
    row.classList.toggle("selected", selectedLayer);
    row.classList.toggle("active", active);
    row.setAttribute("aria-expanded", String(expanded));
    row.innerHTML = `<span></span><i aria-hidden="true">${icon(expanded ? faMinus : faPlus).html.join("")}</i>`;
    row.querySelector("span")!.textContent = displayModuleName(layer.label);
    row.addEventListener("click", (event) => {
      closeUniformScale();
      if (event.shiftKey) {
        toggleSelection(layer.recordId);
        return;
      }
      if (active && expanded && selectedModuleNames().length <= 1) {
        layerFoldAnimator.fold(properties, "closed", () => {
          expandedLayerRecordId = null;
          syncInspector();
        });
        return;
      }
      if (!active && properties.parentElement === layerList) {
        layerFoldAnimator.fold(properties, "closed", () => selectOnlyInCurrentView(layer.recordId));
      } else {
        selectOnlyInCurrentView(layer.recordId);
      }
    });
    layerList.append(row);
    if (expanded) {
      layerList.append(properties);
      if (renderedExpandedLayerRecordId !== layer.recordId) {
        layerFoldAnimator.fold(properties, "open");
      }
    }
  });

  if (properties.parentElement !== layerList) stash.append(properties);
  properties.hidden = false;
  renderedExpandedLayerRecordId = expandedLayerRecordId;
  viewport.dataset.expandedLayer = expandedLayerRecordId ?? "";
}

function setEngineStatus(state: "ready" | "done"): void {
  const connection = requiredElement<HTMLButtonElement>("connection");
  connection.dataset.state = state === "done" ? "kirigamified" : "available";
  connection.setAttribute("aria-label", state === "done" ? "Engine ready, fold up to date" : "Engine ready");
}

function updateMetrics(): void {
  requiredElement<HTMLElement>("selection-count").textContent = viewMode === "mesh"
    ? `${selected.size} selected`
    : `${latestEngineResult?.panels ?? 0} generated panels`;
  diagnostics.refresh();
}

function formatNumber(value: number): string {
  return Number.isInteger(value) ? String(value) : value.toFixed(2);
}

function resizeRenderer(): void {
  const width = Math.max(1, viewport.clientWidth);
  const height = Math.max(1, viewport.clientHeight);
  renderer.setSize(width, height, false);
  camera.aspect = width / height;
  camera.updateProjectionMatrix();
}

function animate(time = 0): void {
  requestAnimationFrame(animate);
  orbit.update();
  translationGizmo.update(camera, templateWorkspaceOpen() ? TEMPLATE_AXIS_DIRECTION : undefined);
  updateMoveAxisCue();
  updateSelectionPulse(time);
  projectionSupportView.sync(editorModel, viewMode === "mesh" ? hostSheet.frame : null);
  viewport.dataset.cameraMode = viewMode;
  viewport.dataset.cameraDistance = String(camera.position.distanceTo(orbit.target));
  renderer.render(scene, camera);
}
