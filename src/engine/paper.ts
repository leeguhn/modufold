/** The A4 host sheet with its popup opening (`paper.build_background_paper`). */
import { A4_LONG, A4_SHORT, EngineError, TOLERANCE, type FittedCut } from "./input.ts";
import { openingFor } from "./openings.ts";
import { bounds, difference, intersection, rectangle, union, type MultiPolygon } from "./polygon.ts";

export interface Paper {
  flat: MultiPolygon;
  front: MultiPolygon;
  back: MultiPolygon;
  bounds: { minX: number; minY: number; maxX: number; maxY: number };
}

const HALF_X = A4_LONG / 2;
const HALF_Y = A4_SHORT / 2;
const SHEET: MultiPolygon = [rectangle(-HALF_X, -HALF_Y, HALF_X, HALF_Y)];
const FRONT_HALF: MultiPolygon = [rectangle(0, -HALF_Y - 1, HALF_X + 1, HALF_Y + 1)];
const BACK_HALF: MultiPolygon = [rectangle(-HALF_X - 1, -HALF_Y - 1, 0, HALF_Y + 1)];

function split(flat: MultiPolygon): Paper {
  const front = intersection(flat, FRONT_HALF);
  const back = intersection(flat, BACK_HALF);
  if (front.length !== 1 || back.length !== 1) throw new EngineError("Paper could not be divided into front and back halves.");
  const [minX, minY, maxX, maxY] = bounds(flat);
  return { flat, front, back, bounds: { minX, minY, maxX, maxY } };
}

/** `flatPanelOutlines` are the uncut flattened panels in sheet coordinates (x, y). */
export function buildPaper(flatPanelOutlines: MultiPolygon[]): Paper {
  const panels = union(...flatPanelOutlines);
  if (panels.length === 0) throw new EngineError("Flat panel Region Union produced no outer regions.");
  const [minX, minY, maxX, maxY] = bounds(panels);
  if (minX < -HALF_X - TOLERANCE || maxX > HALF_X + TOLERANCE || minY < -HALF_Y - TOLERANCE || maxY > HALF_Y + TOLERANCE) {
    throw new EngineError("The flattened popup geometry does not fit inside the host sheet.");
  }
  const flat = difference(SHEET, panels);
  if (flat.length > 1) {
    throw new EngineError(`The popup opening splits the host sheet into ${flat.length} pieces. A module spans the full sheet along the fold; shorten it to leave paper at both ends.`);
  }
  if (flat.length !== 1) throw new EngineError("Could not create the outer paper with its popup opening.");
  return split(flat);
}

/** The full sheet split at the spine (no modules). */
export function hostOnlyPaper(): Paper {
  return split(SHEET);
}

/** Cuts a host-wall opening: wall point (0, y + u, z + v) lies flat at (−z − v, y + u). */
export function cutHostWall(paper: MultiPolygon, cut: FittedCut): MultiPolygon {
  const opening = openingFor(cut);
  const flatX = -cut.z;
  const hole: MultiPolygon = [opening.placed(flatX, cut.y, (du, dv) => [-dv, du])];
  let changed = false;
  const result = paper.flatMap((polygon) => {
    const [x0, y0, x1, y1] = bounds([polygon]);
    const overlaps = flatX + cut.height / 2 > x0 + TOLERANCE && flatX - cut.height / 2 < x1 - TOLERANCE
      && cut.y + cut.width / 2 > y0 + TOLERANCE && cut.y - cut.width / 2 < y1 - TOLERANCE;
    if (!overlaps) return [polygon];
    changed = true;
    return difference([polygon], hole);
  });
  return changed ? result : paper;
}
