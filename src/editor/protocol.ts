export type Vector3Tuple = [number, number, number];

export interface SemanticSourceProvenance {
  kind: "facade-import";
  elementId: string;
  confidence: number;
  evidence: "user-confirmed";
}

export interface SemanticBox {
  id: string;
  primitive: "box";
  size: Vector3Tuple;
  transform: {
    position: Vector3Tuple;
    rotationDegrees: Vector3Tuple;
  };
  source?: SemanticSourceProvenance;
  module?:
    | {
        id: string;
        kind: "stair" | "stepped-roof";
        stepIndex: number;
        stepCount: number;
        orientationQuarterTurns?: 0 | 1 | 2 | 3;
        landingLength?: number;
        baseHeight?: number;
      }
    | {
        id: string;
        kind: "arcade";
        archCount: number;
        pierThickness: number;
        supports: "none" | "top" | "bottom" | "both";
        topSupportHeight: number;
        bottomSupportHeight: number;
      };
}

export interface SemanticRectangleCut {
  id: string;
  primitive: "rectangle-cut";
  plane: "YZ";
  target?: "auto" | "host-wall";
  size: [number, number];
  transform: {
    position: Vector3Tuple;
  };
  source?: SemanticSourceProvenance;
}

export interface SemanticArchCut {
  id: string;
  primitive: "arch-cut";
  plane: "YZ";
  target?: "auto" | "host-wall";
  size: [number, number];
  rise: number;
  transform: {
    position: Vector3Tuple;
  };
  source?: SemanticSourceProvenance;
}

export type SemanticCut = SemanticRectangleCut | SemanticArchCut;

export interface KirigamiRequest {
  protocolVersion: "0.1";
  units: "millimeters";
  solids: SemanticBox[];
  cuts?: SemanticCut[];
  engine: {
    axisOrder: "XZ" | "ZX";
    baseX: number;
    baseZ: number;
    paperCenterY: number;
    inputScale: number;
    foldAngleDegrees: number;
    angularToleranceDegrees: number;
    minimumArea: number;
  };
}

/**
 * The editor constructs requests in a fixed field and solid order, so its JSON
 * representation is a deterministic description of the authored scene.
 */
export function kirigamiRequestSignature(request: KirigamiRequest): string {
  return JSON.stringify(request);
}

export interface EngineMesh {
  id: string;
  positions: number[];
  indices: number[];
  sourceIds?: string[];
}

export interface EngineLine {
  id: string;
  kind: string;
  foldSign: string;
  points: [Vector3Tuple, Vector3Tuple];
}

export interface TemplateGeometry {
  paperMeshes: EngineMesh[];
  panelMeshes: EngineMesh[];
  hinges: EngineLine[];
  paperBounds: {
    minX: number;
    minY: number;
    maxX: number;
    maxY: number;
  };
  spineX: number;
  spine: EngineLine;
}

export interface KirigamiResponse {
  ok: boolean;
  requestId?: string;
  adapter?: string;
  engineConnected?: boolean;
  acceptedSolids?: number;
  acceptedCuts?: number;
  rhinoJob?: KirigamiRequest;
  engineResult?: {
    sourceBreps: number;
    finalBreps: number;
    panels: number;
    xPanels: number;
    zPanels: number;
    hinges: number;
    flattenedPanels: number;
    posedPanels: number;
    flat: boolean;
    flatClosed: boolean;
    poseClosed: boolean;
    maxFlatnessError: number;
    maxClosureError: number;
    inputScale: number;
    timingMs?: {
      sourcePreparation: number;
      preflight: number;
      finalPipeline: number;
      engineCoreTotal: number;
      preflightSkipped: boolean;
    };
    paper: {
      format: "A4";
      width: number;
      height: number;
      foldDimension: "long";
    };
    diagnostics: string[];
    report: string;
    posedPaperMeshes: EngineMesh[];
    posedSpine: EngineLine;
    posedPanelMeshes: EngineMesh[];
    posedHinges: EngineLine[];
    template: TemplateGeometry;
  };
  message?: string;
  error?: string;
}
