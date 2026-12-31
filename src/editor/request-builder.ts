import * as THREE from "three";
import { layoutArcadeOpenings } from "./arcade-module.ts";
import { standardArchRise } from "./arch-module.ts";
import { classifyRectangleCutTarget } from "./cut-target.ts";
import { MIN_BOX_SIZE } from "./editor-constants.ts";
import type { BoxRecord, EditorModel } from "./editor-state.ts";
import type {
  KirigamiRequest,
  SemanticBox,
  SemanticCut
} from "./protocol.ts";
import { layoutFourPaneWindowCuts } from "./window-module.ts";

interface AuthoringFrame {
  baseX: number;
  baseZ: number;
  centerY: number;
}

interface RequestBuilderOptions {
  getAuthoringFrame(): AuthoringFrame | null;
  getFoldAngleDegrees(): number;
  getInputScale(): number;
  getWallWidth(): number;
  getAxisOrder(): "XZ" | "ZX";
  model: EditorModel;
}

export interface KirigamiRequestBuilder {
  build(): KirigamiRequest;
  toSemanticCuts(record: BoxRecord): SemanticCut[];
}

export function createKirigamiRequestBuilder(options: RequestBuilderOptions): KirigamiRequestBuilder {
  function sourceProvenance(record: BoxRecord): SemanticBox["source"] {
    return record.facadeSource
      ? { kind: "facade-import", ...record.facadeSource }
      : undefined;
  }

  function toSemanticBox(record: BoxRecord): SemanticBox {
    const module = record.moduleId ? options.model.stairModules.get(record.moduleId) : undefined;
    return {
      id: record.id,
      primitive: "box",
      size: record.size.toArray(),
      transform: {
        position: record.mesh.position.toArray(),
        rotationDegrees: [
          THREE.MathUtils.radToDeg(record.mesh.rotation.x),
          THREE.MathUtils.radToDeg(record.mesh.rotation.y),
          THREE.MathUtils.radToDeg(record.mesh.rotation.z)
        ]
      },
      source: sourceProvenance(record),
      module: record.solidPattern === "arcade" && record.arcade
        ? {
            id: record.id,
            kind: "arcade",
            archCount: record.arcade.archCount,
            pierThickness: record.arcade.pierThickness,
            supports: record.arcade.supports,
            topSupportHeight: record.arcade.topSupportHeight,
            bottomSupportHeight: record.arcade.bottomSupportHeight
          }
        : module && record.stepIndex !== undefined
          ? {
              id: module.id,
              kind: module.profile === "stepped-roof" ? "stepped-roof" : "stair",
              stepIndex: record.stepIndex,
              stepCount: module.stepCount,
              orientationQuarterTurns: module.orientationQuarterTurns,
              landingLength: module.landingLength,
              baseHeight: module.baseHeight
            }
          : undefined
    };
  }

  function toArcadeCuts(record: BoxRecord): SemanticCut[] {
    if (record.solidPattern !== "arcade" || !record.arcade) return [];
    return layoutArcadeOpenings(record.size.y, record.size.z, record.arcade, MIN_BOX_SIZE)
      .map((opening) => ({
        id: `${record.id}:arch-${String(opening.index + 1).padStart(2, "0")}`,
        primitive: "arch-cut" as const,
        plane: "YZ" as const,
        target: "auto" as const,
        size: [opening.width, opening.height] as [number, number],
        rise: opening.rise,
        transform: {
          position: [
            record.mesh.position.x + record.size.x / 2,
            record.mesh.position.y + opening.centerY,
            record.mesh.position.z + opening.centerZ
          ] as [number, number, number]
        },
        source: sourceProvenance(record)
      }));
  }

  function toSemanticCuts(record: BoxRecord): SemanticCut[] {
    const authoringFrame = options.getAuthoringFrame();
    const target = classifyRectangleCutTarget(
      record.mesh.position.x,
      authoringFrame?.baseX ?? record.mesh.position.x,
      Math.max(1e-6, options.getWallWidth() * 1e-6)
    );
    if (record.cutPattern === "arch") {
      return [{
        id: record.id,
        primitive: "arch-cut",
        plane: "YZ",
        target,
        size: [record.size.y, record.size.z],
        rise: standardArchRise(record.size.y, record.size.z),
        transform: { position: record.mesh.position.toArray() },
        source: sourceProvenance(record)
      }];
    }
    if (record.cutPattern !== "window-four-pane") {
      return [{
        id: record.id,
        primitive: "rectangle-cut",
        plane: "YZ",
        target,
        size: [record.size.y, record.size.z],
        transform: { position: record.mesh.position.toArray() },
        source: sourceProvenance(record)
      }];
    }

    return layoutFourPaneWindowCuts(
      record.size.y,
      record.size.z,
      record.mullionSize ?? MIN_BOX_SIZE
    ).map((pane) => ({
      id: `${record.id}:${pane.suffix}`,
      primitive: "rectangle-cut" as const,
      plane: "YZ" as const,
      target,
      size: [pane.width, pane.height],
      source: sourceProvenance(record),
      transform: {
        position: [
          record.mesh.position.x,
          record.mesh.position.y + pane.offsetY,
          record.mesh.position.z + pane.offsetZ
        ]
      }
    }));
  }

  return {
    build(): KirigamiRequest {
      const solids = Array.from(options.model.boxes.values())
        .filter((record) => record.kind === "solid")
        .map(toSemanticBox);
      const cuts = Array.from(options.model.boxes.values())
        .filter((record) => record.kind === "cut")
        .flatMap(toSemanticCuts)
        .concat(
          Array.from(options.model.boxes.values())
            .filter((record) => record.solidPattern === "arcade")
            .flatMap(toArcadeCuts)
        );
      const authoringFrame = options.getAuthoringFrame();
      return {
        protocolVersion: "0.1",
        units: "millimeters",
        solids,
        cuts,
        engine: {
          axisOrder: options.getAxisOrder(),
          baseX: authoringFrame?.baseX ?? 0,
          baseZ: authoringFrame?.baseZ ?? 0,
          paperCenterY: authoringFrame?.centerY ?? 0,
          inputScale: options.getInputScale(),
          foldAngleDegrees: options.getFoldAngleDegrees(),
          angularToleranceDegrees: 5,
          minimumArea: 0
        }
      };
    },
    toSemanticCuts
  };
}
