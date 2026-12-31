import { readdir, readFile } from "node:fs/promises";
import path from "node:path";

import type {
  KirigamiRequest,
  SemanticBox,
  SemanticCut,
  Vector3Tuple
} from "../../src/editor/protocol.ts";

/** One scene with a recorded reference in `tests/fixtures/engine/`. */
export interface ReferenceScene {
  name: string;
  request: KirigamiRequest;
}

export const FOCUSED_ENGINE: KirigamiRequest["engine"] = {
  axisOrder: "XZ",
  baseX: 0,
  baseZ: 0,
  paperCenterY: 0,
  inputScale: 1,
  foldAngleDegrees: 90,
  angularToleranceDegrees: 5,
  minimumArea: 0
};

const PRESET_DIRECTORY = path.join("tests", "fixtures", "engine", "presets");
const FIXTURE_DIRECTORY = path.join("tests", "fixtures");

/** Rotates box positions about a vertical axis through `pivot` and turns each box with it. */
export function rotateBoxesAboutZ(
  boxes: SemanticBox[],
  quarterTurns: 0 | 1 | 2 | 3,
  pivot: [number, number]
): SemanticBox[] {
  const angle = quarterTurns * Math.PI / 2;
  const cos = Math.round(Math.cos(angle));
  const sin = Math.round(Math.sin(angle));
  return boxes.map((box) => {
    const [x, y, z] = box.transform.position;
    const dx = x - pivot[0];
    const dy = y - pivot[1];
    const [rx, ry, rz] = box.transform.rotationDegrees;
    return {
      ...box,
      size: [...box.size],
      transform: {
        position: [pivot[0] + dx * cos - dy * sin, pivot[1] + dx * sin + dy * cos, z],
        rotationDegrees: [rx, ry, rz + 90 * quarterTurns]
      },
      ...(box.module ? { module: { ...box.module } } : {})
    };
  });
}

function box(id: string, size: Vector3Tuple, position: Vector3Tuple): SemanticBox {
  return {
    id,
    primitive: "box",
    size,
    transform: { position, rotationDegrees: [0, 0, 0] }
  };
}

function focusedRequest(
  solids: SemanticBox[],
  cuts: SemanticCut[] = [],
  engine: Partial<KirigamiRequest["engine"]> = {}
): KirigamiRequest {
  return {
    protocolVersion: "0.1",
    units: "millimeters",
    solids,
    cuts,
    engine: { ...FOCUSED_ENGINE, ...engine }
  };
}

function stair(quarterTurns: 0 | 1 | 2 | 3): SemanticBox[] {
  const steps = [0, 1, 2].map((index) => ({
    ...box(`stair-1:step:${index + 1}`, [40, 20, 10 * (index + 1)], [20, -20 + 20 * index, 5 * (index + 1)]),
    module: {
      id: "stair-1",
      kind: "stair" as const,
      stepIndex: index,
      stepCount: 3,
      orientationQuarterTurns: quarterTurns
    }
  }));
  return rotateBoxesAboutZ(steps, quarterTurns, [40, 0]);
}

function focusedScenes(): ReferenceScene[] {
  const singleBox = () => [box("box-1", [40, 60, 30], [20, 0, 15])];
  const cutBox = () => [box("box-1", [40, 80, 60], [20, 0, 30])];
  const hostWallCut: SemanticCut = {
    id: "host-cut-1",
    primitive: "rectangle-cut",
    plane: "YZ",
    target: "host-wall",
    size: [20, 30],
    transform: { position: [0, 60, 60] }
  };
  return [
    { name: "single-box", request: focusedRequest(singleBox()) },
    ...([0, 1, 2, 3] as const).map((turns) => ({
      name: `stair-q${turns}`,
      request: focusedRequest(stair(turns))
    })),
    { name: "stair-q0-zx", request: focusedRequest(stair(0), [], { axisOrder: "ZX" }) },
    {
      name: "rectangle-cut",
      request: focusedRequest(cutBox(), [{
        id: "cut-1",
        primitive: "rectangle-cut",
        plane: "YZ",
        target: "auto",
        size: [20, 30],
        transform: { position: [40, 0, 15] }
      }])
    },
    {
      name: "arch-cut",
      request: focusedRequest(cutBox(), [{
        id: "arch-1",
        primitive: "arch-cut",
        plane: "YZ",
        target: "auto",
        size: [20, 40],
        rise: 10,
        transform: { position: [40, 0, 20] }
      }])
    },
    { name: "host-wall-cut", request: focusedRequest(singleBox(), [hostWallCut]) },
    { name: "host-sheet-only", request: focusedRequest([], [hostWallCut]) },
    { name: "single-box-fold-45", request: focusedRequest(singleBox(), [], { foldAngleDegrees: 45 }) },
    { name: "stair-q0-fold-45", request: focusedRequest(stair(0), [], { foldAngleDegrees: 45 }) }
  ];
}

async function readJson(file: string): Promise<unknown> {
  return JSON.parse(await readFile(file, "utf8"));
}

/** Every reference scene, in a fixed order: request fixtures, presets, focused cases. */
export async function loadReferenceScenes(repoRoot: string): Promise<ReferenceScene[]> {
  const fixtureFiles = (await readdir(path.join(repoRoot, FIXTURE_DIRECTORY)))
    .filter((file) => /^rhino-.*\.json$/.test(file))
    .sort();
  const fixtures = await Promise.all(fixtureFiles.map(async (file) => ({
    name: `fixture-${file.replace(/\.json$/, "")}`,
    request: await readJson(path.join(repoRoot, FIXTURE_DIRECTORY, file)) as KirigamiRequest
  })));

  const presetFiles = (await readdir(path.join(repoRoot, PRESET_DIRECTORY)))
    .filter((file) => /^kirigami-preset-.*\.json$/.test(file))
    .sort();
  const presets = await Promise.all(presetFiles.map(async (file) => {
    const preset = await readJson(path.join(repoRoot, PRESET_DIRECTORY, file)) as { request?: KirigamiRequest };
    if (!preset.request) throw new Error(`${file} has no embedded request.`);
    return {
      name: `preset-${file.replace(/^kirigami-preset-/, "").replace(/\.json$/, "")}`,
      request: preset.request
    };
  }));

  return [...fixtures, ...presets, ...focusedScenes()];
}
