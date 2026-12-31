import type { KirigamiRequest, SemanticBox, SemanticCut } from "./protocol.ts";
import type { KirigamiModulePreset, PresetEditorState } from "./preset.ts";
import type { QuarterTurn, StairModuleState } from "./stair-module.ts";

const WINDOW_PANE_SUFFIX = /:(bottom-left|bottom-right|top-left|top-right)$/u;

export function parseKirigamiPreset(value: unknown): KirigamiModulePreset {
  if (!value || typeof value !== "object") throw new Error("The selected file is not a ModuFold preset.");
  const preset = value as Partial<KirigamiModulePreset>;
  if (preset.schema !== "kirigami-module-preset" || preset.version !== "0.1" || !isRequest(preset.request)) {
    throw new Error("The selected file is not a supported ModuFold 0.1 preset.");
  }
  return preset as KirigamiModulePreset;
}

export function editorStateFromPreset(preset: KirigamiModulePreset): PresetEditorState {
  if (preset.authoring?.editor) return preset.authoring.editor;
  return legacyEditorState(preset.request, preset.authoring?.snap?.enabled ?? true);
}

function legacyEditorState(request: KirigamiRequest, snapEnabled: boolean): PresetEditorState {
  const boxes: PresetEditorState["boxes"] = [];
  const stairs: PresetEditorState["stairs"] = [];
  const moduleGroups = new Map<string, SemanticBox[]>();
  for (const solid of request.solids) {
    if (solid.module?.kind === "stair" || solid.module?.kind === "stepped-roof") {
      const group = moduleGroups.get(solid.module.id) ?? [];
      group.push(solid);
      moduleGroups.set(solid.module.id, group);
      continue;
    }
    if (solid.module?.kind === "arcade") {
      boxes.push({
        id: solid.id,
        kind: "solid",
        size: [...solid.size],
        position: [...solid.transform.position],
        rotation: degreesToRadians(solid.transform.rotationDegrees),
        solidPattern: "arcade",
        arcade: {
          archCount: solid.module.archCount,
          pierThickness: solid.module.pierThickness,
          supports: solid.module.supports,
          topSupportHeight: solid.module.topSupportHeight,
          bottomSupportHeight: solid.module.bottomSupportHeight
        },
        facadeSource: source(solid)
      });
      continue;
    }
    boxes.push({
      id: solid.id,
      kind: "solid",
      size: [...solid.size],
      position: [...solid.transform.position],
      rotation: degreesToRadians(solid.transform.rotationDegrees),
      solidPattern: /^Facade\s/iu.test(solid.id) ? "facade" : undefined,
      facadeSource: source(solid)
    });
  }

  for (const [moduleId, members] of moduleGroups) {
    const first = members[0]!;
    const module = first.module!;
    if (module.kind !== "stair" && module.kind !== "stepped-roof") continue;
    const bounds = solidBounds(members);
    const quarterTurns = (module.orientationQuarterTurns ?? 0) as QuarterTurn;
    const baseHeight = module.baseHeight ?? 0;
    const runRise = Math.max(0, bounds.maxZ - bounds.minZ - baseHeight);
    const width = quarterTurns % 2 === 0 ? bounds.maxX - bounds.minX : bounds.maxY - bounds.minY;
    const totalRun = module.kind === "stepped-roof"
      ? runRise * 2
      : runRise + (module.landingLength ?? 0);
    const centerX = (bounds.minX + bounds.maxX) / 2;
    const centerY = (bounds.minY + bounds.maxY) / 2;
    const state: StairModuleState = {
      min: { x: centerX - width / 2, y: centerY - totalRun / 2, z: bounds.minZ },
      width,
      runRise,
      landingLength: module.landingLength ?? 0,
      baseHeight,
      stepCount: module.stepCount,
      profile: module.kind === "stepped-roof" ? "stepped-roof" : undefined,
      orientationQuarterTurns: quarterTurns
    };
    stairs.push({
      id: moduleId,
      name: `${module.kind === "stepped-roof" ? "Roof" : "Stair"} ${moduleId.match(/\d+$/u)?.[0] ?? moduleId}`,
      state
    });
  }

  const arcadeCutIds = new Set(
    boxes.filter((box) => box.solidPattern === "arcade").map((box) => `${box.id}:arch-`)
  );
  const cuts = request.cuts ?? [];
  const windowGroups = new Map<string, SemanticCut[]>();
  for (const cut of cuts) {
    if (Array.from(arcadeCutIds).some((prefix) => cut.id.startsWith(prefix))) continue;
    const suffix = cut.id.match(WINDOW_PANE_SUFFIX);
    if (suffix) {
      const id = cut.id.replace(WINDOW_PANE_SUFFIX, "");
      const group = windowGroups.get(id) ?? [];
      group.push(cut);
      windowGroups.set(id, group);
      continue;
    }
    boxes.push({
      id: cut.id,
      kind: "cut",
      size: [1, cut.size[0], cut.size[1]],
      position: [...cut.transform.position],
      rotation: [0, 0, 0],
      cutPattern: cut.primitive === "arch-cut" ? "arch" : "door",
      facadeSource: source(cut)
    });
  }
  for (const [id, panes] of windowGroups) {
    if (panes.length !== 4) throw new Error(`Window ${id} is missing one or more pane records.`);
    const bounds = cutBounds(panes);
    const left = panes.filter((pane) => pane.transform.position[1] < (bounds.minY + bounds.maxY) / 2);
    const right = panes.filter((pane) => pane.transform.position[1] > (bounds.minY + bounds.maxY) / 2);
    const leftMax = Math.max(...left.map((pane) => pane.transform.position[1] + pane.size[0] / 2));
    const rightMin = Math.min(...right.map((pane) => pane.transform.position[1] - pane.size[0] / 2));
    boxes.push({
      id,
      kind: "cut",
      size: [1, bounds.maxY - bounds.minY, bounds.maxZ - bounds.minZ],
      position: [panes[0]!.transform.position[0], (bounds.minY + bounds.maxY) / 2, (bounds.minZ + bounds.maxZ) / 2],
      rotation: [0, 0, 0],
      cutPattern: "window-four-pane",
      mullionSize: Math.max(0, rightMin - leftMax),
      facadeSource: source(panes[0]!)
    });
  }

  const firstId = stairs[0] ? `${stairs[0].id}-step-01` : boxes[0]?.id ?? null;
  return {
    boxes,
    stairs,
    selected: firstId ? [firstId] : [],
    primarySelection: firstId,
    expandedLayerRecordId: firstId,
    snapEnabled,
    axisOrder: request.engine.axisOrder,
    foldAngle: String(request.engine.foldAngleDegrees),
    counters: nextCounters(boxes, stairs)
  };
}

function isRequest(value: unknown): value is KirigamiRequest {
  if (!value || typeof value !== "object") return false;
  const request = value as Partial<KirigamiRequest>;
  return request.protocolVersion === "0.1" && request.units === "millimeters" &&
    Array.isArray(request.solids) && Boolean(request.engine);
}

function source(item: SemanticBox | SemanticCut) {
  return item.source ? {
    elementId: item.source.elementId,
    confidence: item.source.confidence,
    evidence: item.source.evidence
  } : undefined;
}

function degreesToRadians(rotation: [number, number, number]): [number, number, number] {
  return rotation.map((value) => value * Math.PI / 180) as [number, number, number];
}

function solidBounds(solids: SemanticBox[]) {
  return solids.reduce((bounds, solid) => ({
    minX: Math.min(bounds.minX, solid.transform.position[0] - solid.size[0] / 2),
    maxX: Math.max(bounds.maxX, solid.transform.position[0] + solid.size[0] / 2),
    minY: Math.min(bounds.minY, solid.transform.position[1] - solid.size[1] / 2),
    maxY: Math.max(bounds.maxY, solid.transform.position[1] + solid.size[1] / 2),
    minZ: Math.min(bounds.minZ, solid.transform.position[2] - solid.size[2] / 2),
    maxZ: Math.max(bounds.maxZ, solid.transform.position[2] + solid.size[2] / 2)
  }), { minX: Infinity, maxX: -Infinity, minY: Infinity, maxY: -Infinity, minZ: Infinity, maxZ: -Infinity });
}

function cutBounds(cuts: SemanticCut[]) {
  return cuts.reduce((bounds, cut) => ({
    minY: Math.min(bounds.minY, cut.transform.position[1] - cut.size[0] / 2),
    maxY: Math.max(bounds.maxY, cut.transform.position[1] + cut.size[0] / 2),
    minZ: Math.min(bounds.minZ, cut.transform.position[2] - cut.size[1] / 2),
    maxZ: Math.max(bounds.maxZ, cut.transform.position[2] + cut.size[1] / 2)
  }), { minY: Infinity, maxY: -Infinity, minZ: Infinity, maxZ: -Infinity });
}

function nextCounters(boxes: PresetEditorState["boxes"], stairs: PresetEditorState["stairs"]): PresetEditorState["counters"] {
  const maximum = (prefix: string, ids: string[]) => Math.max(0, ...ids.map((id) => {
    const match = id.match(new RegExp(`^${prefix}\\s*-?\\s*(\\d+)`, "iu"));
    return match ? Number(match[1]) : 0;
  })) + 1;
  const boxIds = boxes.map((box) => box.id);
  return [
    maximum("Box", boxIds),
    maximum("stair", stairs.map((stair) => stair.id)),
    maximum("roof", stairs.map((stair) => stair.id)),
    maximum("Door", boxIds),
    maximum("Arch", boxIds),
    maximum("Window", boxIds),
    maximum("Facade", boxIds)
  ];
}
