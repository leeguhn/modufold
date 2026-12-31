/** Request validation and A4 fitting. */
import type { KirigamiRequest } from "../editor/protocol.ts";
import type { Vec3 } from "./math.ts";

export const TOLERANCE = 0.001;
export const A4_LONG = 297;
export const A4_SHORT = 210;

/** An error whose message is shown to the user as the failure sentence. */
export class EngineError extends Error {}

export interface FittedBox { id: string; min: Vec3; max: Vec3 }

export interface FittedCut {
  id: string;
  primitive: "rectangle-cut" | "arch-cut";
  target: "auto" | "host-wall";
  x: number;
  y: number;
  z: number;
  width: number;
  height: number;
  rise: number;
}

export interface FittedScene {
  boxes: FittedBox[];
  cuts: FittedCut[];
  inputScale: number;
  axisOrder: "XZ" | "ZX";
  foldAngleDegrees: number;
}

const ANGLE_EPSILON = 1e-6;

function quarterTurns(degrees: number): number {
  const turns = Math.round(degrees / 90);
  if (!Number.isFinite(degrees) || Math.abs(degrees - turns * 90) > ANGLE_EPSILON) {
    throw new EngineError("Modules may only turn about the vertical axis in quarter turns.");
  }
  return ((turns % 4) + 4) % 4;
}

function finite(value: unknown, label: string): number {
  const number = Number(value);
  if (!Number.isFinite(number)) throw new EngineError(`The request is missing a valid ${label}.`);
  return number;
}

export function fitRequest(request: KirigamiRequest): FittedScene {
  const engine = request.engine;
  const baseX = finite(engine.baseX, "wall position");
  const baseZ = finite(engine.baseZ, "ground position");
  const centerY = finite(engine.paperCenterY, "paper centre");
  const scale = finite(engine.inputScale, "input scale");
  if (scale <= 0) throw new EngineError("Could not derive a valid A4 fit scale.");
  if (engine.axisOrder !== "XZ" && engine.axisOrder !== "ZX") throw new EngineError("The axis order must be XZ or ZX.");
  const foldAngleDegrees = finite(engine.foldAngleDegrees ?? 90, "fold angle");
  const origin: Vec3 = [baseX, centerY, baseZ];
  const fit = (value: number, axis: 0 | 1 | 2) => (value - origin[axis]) * scale;

  const boxes = request.solids.map((solid): FittedBox => {
    if (solid.primitive !== "box") throw new EngineError("The browser engine accepts semantic boxes only.");
    const [width, depth, height] = solid.size.map(Number) as Vec3;
    if (!(Math.min(width, depth, height) > 0)) throw new EngineError("Box dimensions must be positive.");
    const [rx, ry, rz] = (solid.transform.rotationDegrees ?? [0, 0, 0]).map(Number) as Vec3;
    if (Math.abs(rx - 360 * Math.round(rx / 360)) > ANGLE_EPSILON || Math.abs(ry - 360 * Math.round(ry / 360)) > ANGLE_EPSILON) {
      throw new EngineError("Modules may only turn about the vertical axis in quarter turns.");
    }
    const odd = quarterTurns(rz) % 2 === 1;
    const half: Vec3 = [(odd ? depth : width) / 2, (odd ? width : depth) / 2, height / 2];
    const [x, y, z] = solid.transform.position.map(Number) as Vec3;
    if (![x, y, z].every(Number.isFinite)) throw new EngineError(`Module ${solid.id} has an invalid position.`);
    if (Math.min(width, depth, height) * scale < TOLERANCE) throw new EngineError(`Module ${solid.id} is thinner than the model tolerance.`);
    const center: Vec3 = [x, y, z];
    return {
      id: String(solid.id ?? "solid"),
      min: [0, 1, 2].map((axis) => fit(center[axis]! - half[axis]!, axis as 0 | 1 | 2)) as Vec3,
      max: [0, 1, 2].map((axis) => fit(center[axis]! + half[axis]!, axis as 0 | 1 | 2)) as Vec3
    };
  });
  for (const box of boxes) {
    if (box.min[0] < -TOLERANCE || box.min[2] < -TOLERANCE) {
      throw new EngineError("A module extends behind the wall or below the ground.");
    }
  }

  const cuts = (request.cuts ?? []).map((cut): FittedCut => {
    if ((cut.primitive !== "rectangle-cut" && cut.primitive !== "arch-cut") || cut.plane !== "YZ") {
      throw new EngineError("The browser engine accepts YZ rectangle and arch cuts only.");
    }
    const [width, height] = cut.size.map(Number) as [number, number];
    if (!(Math.min(width, height) > 0)) throw new EngineError("Cut dimensions must be positive.");
    const rise = cut.primitive === "arch-cut" ? Number(cut.rise) : 0;
    if (cut.primitive === "arch-cut" && !(rise > 0 && rise < height)) {
      throw new EngineError("Arch rise must be positive and smaller than its total height.");
    }
    const [x, y, z] = cut.transform.position.map(Number) as Vec3;
    return {
      id: String(cut.id ?? "cut"),
      primitive: cut.primitive,
      target: cut.target === "host-wall" ? "host-wall" : "auto",
      x: fit(x, 0), y: fit(y, 1), z: fit(z, 2),
      width: width * scale, height: height * scale, rise: rise * scale
    };
  });

  return {
    boxes,
    cuts,
    inputScale: scale,
    axisOrder: engine.axisOrder,
    foldAngleDegrees
  };
}
