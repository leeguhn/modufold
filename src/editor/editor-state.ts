import * as THREE from "three";
import type { ArcadeParameters } from "./arcade-module.ts";
import type { Vector3Tuple } from "./protocol.ts";
import type { PaperSnapGrid } from "./snap-math.ts";
import type { SnapBounds3 } from "./module-snap.ts";
import type { QuarterTurn, StairModuleState } from "./stair-module.ts";
import type { AxisName } from "./translation-gizmo.ts";

export type CutPattern = "door" | "window-four-pane" | "arch";
export type ViewMode = "mesh" | "kirigami";
export type StairFaceRole = "side" | "treads" | "bottom" | "risers" | "back";

export interface FacadeSourceProvenance {
  elementId: string;
  confidence: number;
  evidence: "user-confirmed";
}

export interface BoxRecord {
  id: string;
  kind: "solid" | "cut";
  mesh: THREE.Mesh<THREE.BufferGeometry, THREE.Material>;
  edges: THREE.LineSegments<THREE.BufferGeometry, THREE.LineBasicMaterial>;
  faceHighlights: Map<string, THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>>;
  size: THREE.Vector3;
  cutPattern?: CutPattern;
  mullionSize?: number;
  facadeSource?: FacadeSourceProvenance;
  facadeParentId?: string;
  solidPattern?: "arcade" | "facade";
  arcade?: ArcadeParameters;
  moduleId?: string;
  stepIndex?: number;
}

export interface StairModule extends StairModuleState {
  id: string;
  name: string;
  boxIds: string[];
  orientationQuarterTurns: QuarterTurn;
}

export interface StairVisual {
  mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
  edges: THREE.LineSegments<THREE.BufferGeometry, THREE.LineBasicMaterial>;
  selectionEdges: THREE.LineSegments<THREE.BufferGeometry, THREE.LineDashedMaterial>;
  faceHighlights: Map<string, THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>>;
  profileKey: string;
}

export interface EditorModel {
  boxes: Map<string, BoxRecord>;
  outlines: Map<string, THREE.LineSegments<THREE.BufferGeometry, THREE.LineDashedMaterial>>;
  selected: Set<string>;
  stairModules: Map<string, StairModule>;
  stairVisuals: Map<string, StairVisual>;
}

export function createEditorModel(): EditorModel {
  return {
    boxes: new Map(),
    outlines: new Map(),
    selected: new Set(),
    stairModules: new Map(),
    stairVisuals: new Map()
  };
}

export interface CameraViewState {
  position: THREE.Vector3;
  target: THREE.Vector3;
  zoom: number;
}

export interface ResizeFaceHandle {
  key: string;
  record: BoxRecord;
  role: "boundary" | StairFaceRole;
  highlightKey: string;
  completionHighlightKey?: string;
  completionAnchor?: number;
  axis: AxisName;
  sign: -1 | 1;
  worldPoint: THREE.Vector3;
  edgeSegment?: number;
  edgeSegments?: number[];
}

export interface FaceResizeState {
  face: ResizeFaceHandle;
  pointerId: number;
  /** The canvas, or the template stage when the gesture started there. */
  captureTarget: HTMLElement;
  startClient: THREE.Vector2;
  initialBoundaryDimension: number;
  initialSize: THREE.Vector3;
  initialPosition: THREE.Vector3;
  initialQuaternion: THREE.Quaternion;
  projectedAxis: {
    axis: AxisName;
    sign: -1 | 1;
    screenDirection: THREE.Vector2;
    pixelsPerWorldUnit: number;
  };
  stair?: {
    moduleId: string;
    initial: StairModuleState;
  };
  arcade?: {
    initial: ArcadeParameters;
  };
}

export interface SelectionTranslationState {
  startPrimary: THREE.Vector3;
  startBoxPositions: Map<string, THREE.Vector3>;
  startStairMins: Map<string, THREE.Vector3>;
  startBounds: THREE.Box3;
  startSnapMembers: Array<{ bounds: SnapBounds3; completeToSheet: boolean }>;
  excludedPeerKeys: Set<string>;
}

export interface GizmoTranslationState {
  axis: AxisName;
  pointerId: number;
  target: HTMLElement;
  startClient: THREE.Vector2;
  screenDirection: THREE.Vector2;
  pixelsPerWorldUnit: number;
  selection: SelectionTranslationState;
  snapGrid: PaperSnapGrid | null;
  templateMode: boolean;
}

export type UniformScaleAnchor = Record<AxisName, -1 | 0 | 1>;

export type UniformScaleMember =
  | {
      kind: "box";
      id: string;
      size: THREE.Vector3;
      position: THREE.Vector3;
      quaternion: THREE.Quaternion;
      arcade?: ArcadeParameters;
    }
  | {
      kind: "cut";
      id: string;
      size: THREE.Vector3;
      position: THREE.Vector3;
      cutPattern: CutPattern;
      mullionSize?: number;
      containerBounds?: { min: THREE.Vector3; max: THREE.Vector3 };
      containerScalesWithSelection: boolean;
    }
  | { kind: "stair"; moduleId: string; state: StairModuleState };

export interface UniformScaleBaseline {
  members: UniformScaleMember[];
  bounds: { min: THREE.Vector3; max: THREE.Vector3 };
  pivot: THREE.Vector3;
  anchor: UniformScaleAnchor;
}

export type ModuleClipboard =
  | {
      kind: "box";
      sourceId: string;
      size: Vector3Tuple;
      position: Vector3Tuple;
      orientationQuarterTurns: QuarterTurn;
      solidPattern?: "facade";
      facadeSource?: FacadeSourceProvenance;
    }
  | {
      kind: "cut";
      sourceId: string;
      size: Vector3Tuple;
      position: Vector3Tuple;
      cutPattern: CutPattern;
      mullionSize?: number;
      facadeParentId?: string;
      facadeSource?: FacadeSourceProvenance;
    }
  | {
      kind: "stair";
      sourceId: string;
      state: StairModuleState;
    }
  | {
      kind: "arcade";
      sourceId: string;
      size: Vector3Tuple;
      position: Vector3Tuple;
      parameters: ArcadeParameters;
      facadeParentId?: string;
      facadeSource?: FacadeSourceProvenance;
    };

export interface SelectionClipboard {
  items: ModuleClipboard[];
  primarySourceId: string;
}

export type CopiedSource =
  | { kind: "box"; id: string }
  | { kind: "cut"; id: string }
  | { kind: "stair"; id: string }
  | { kind: "arcade"; id: string };
