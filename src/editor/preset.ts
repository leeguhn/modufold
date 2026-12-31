import type { KirigamiRequest } from "./protocol.ts";
import type { PaperSnapGrid } from "./snap-math.ts";
import type { ArcadeParameters } from "./arcade-module.ts";
import type { BoxRecord, CutPattern } from "./editor-state.ts";
import type { StairModuleState } from "./stair-module.ts";

export interface PresetEditorState {
  boxes: Array<{
    id: string;
    kind: "solid" | "cut";
    size: [number, number, number];
    position: [number, number, number];
    rotation: [number, number, number];
    cutPattern?: CutPattern;
    mullionSize?: number;
    facadeSource?: BoxRecord["facadeSource"];
    facadeParentId?: string;
    solidPattern?: "arcade" | "facade";
    arcade?: ArcadeParameters;
  }>;
  stairs: Array<{ id: string; name: string; state: StairModuleState }>;
  selected: string[];
  primarySelection: string | null;
  expandedLayerRecordId: string | null;
  snapEnabled: boolean;
  axisOrder: string;
  foldAngle: string;
  counters: [number, number, number, number, number, number, number];
}

export interface KirigamiModulePreset {
  schema: "kirigami-module-preset";
  version: "0.1";
  name: string;
  createdAt: string;
  authoring: {
    paper: {
      format: "A4";
      foldDimension: "long";
    };
    snap: {
      enabled: boolean;
      percentage: number;
      origin: PaperSnapGrid["origin"];
      step: PaperSnapGrid["step"];
    };
    editor?: PresetEditorState;
  };
  request: KirigamiRequest;
}

export function buildKirigamiModulePreset(options: {
  name: string;
  createdAt: string;
  request: KirigamiRequest;
  snapGrid: PaperSnapGrid;
  snapEnabled: boolean;
  snapPercentage: number;
  editorState?: PresetEditorState;
}): KirigamiModulePreset {
  return {
    schema: "kirigami-module-preset",
    version: "0.1",
    name: options.name,
    createdAt: options.createdAt,
    authoring: {
      paper: {
        format: "A4",
        foldDimension: "long"
      },
      snap: {
        enabled: options.snapEnabled,
        percentage: options.snapPercentage,
        origin: { ...options.snapGrid.origin },
        step: { ...options.snapGrid.step }
      },
      editor: options.editorState
    },
    request: options.request
  };
}
