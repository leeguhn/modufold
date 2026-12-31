import { layoutArchOutline, standardArchRise, type ArchProfilePoint } from "./arch-module.ts";

export type ArcadeSupports = "none" | "top" | "bottom" | "both";

export interface ArcadeParameters {
  archCount: number;
  pierThickness: number;
  supports: ArcadeSupports;
  topSupportHeight: number;
  bottomSupportHeight: number;
}

export interface ArcadeOpeningLayout {
  index: number;
  centerY: number;
  centerZ: number;
  width: number;
  height: number;
  rise: number;
}

export interface ArcadeProfileLoop {
  points: ArchProfilePoint[];
  hole: boolean;
}

export const MIN_ARCADE_ARCH_COUNT = 1;
export const MAX_ARCADE_ARCH_COUNT = 12;

export function clampArcadeArchCount(value: number): number {
  if (!Number.isFinite(value)) return 1;
  return Math.min(MAX_ARCADE_ARCH_COUNT, Math.max(MIN_ARCADE_ARCH_COUNT, Math.round(value)));
}

export function arcadeHasTopSupport(supports: ArcadeSupports): boolean {
  return supports === "top" || supports === "both";
}

export function arcadeHasBottomSupport(supports: ArcadeSupports): boolean {
  return supports === "bottom" || supports === "both";
}

export function minimumArcadeWidth(
  archCountValue: number,
  pierThickness: number,
  minimumOpeningWidth: number
): number {
  const archCount = clampArcadeArchCount(archCountValue);
  return (archCount + 1) * pierThickness + archCount * minimumOpeningWidth;
}

export function maximumArcadePierThickness(
  width: number,
  archCountValue: number,
  minimumOpeningWidth: number
): number {
  const archCount = clampArcadeArchCount(archCountValue);
  return Math.max(0, (width - archCount * minimumOpeningWidth) / (archCount + 1));
}

export function layoutArcadeOpenings(
  width: number,
  height: number,
  parameters: ArcadeParameters,
  minimumDimension = 1
): ArcadeOpeningLayout[] {
  const archCount = clampArcadeArchCount(parameters.archCount);
  const pierThickness = Math.min(
    Math.max(minimumDimension, parameters.pierThickness),
    maximumArcadePierThickness(width, archCount, minimumDimension)
  );
  const topSupportHeight = arcadeHasTopSupport(parameters.supports)
    ? Math.max(0, parameters.topSupportHeight)
    : 0;
  const bottomSupportHeight = arcadeHasBottomSupport(parameters.supports)
    ? Math.max(0, parameters.bottomSupportHeight)
    : 0;
  const bodyHeight = Math.max(
    minimumDimension * 2,
    height - topSupportHeight - bottomSupportHeight
  );
  const openingHeight = Math.max(minimumDimension, bodyHeight - pierThickness);
  const openingWidth = Math.max(
    minimumDimension,
    (width - (archCount + 1) * pierThickness) / archCount
  );
  const bodyBottom = -height / 2 + bottomSupportHeight;

  return Array.from({ length: archCount }, (_, index) => ({
    index,
    centerY: -width / 2 + pierThickness + openingWidth / 2 + index * (openingWidth + pierThickness),
    centerZ: bodyBottom + openingHeight / 2,
    width: openingWidth,
    height: openingHeight,
    rise: standardArchRise(openingWidth, openingHeight)
  }));
}

export function layoutArcadeProfileLoops(
  width: number,
  height: number,
  parameters: ArcadeParameters,
  minimumDimension = 1
): ArcadeProfileLoop[] {
  const openings = layoutArcadeOpenings(width, height, parameters, minimumDimension);
  const outer = [
    { y: -width / 2, z: -height / 2 },
    { y: width / 2, z: -height / 2 },
    { y: width / 2, z: height / 2 },
    { y: -width / 2, z: height / 2 }
  ];

  if (arcadeHasBottomSupport(parameters.supports)) {
    return [
      { points: outer, hole: false },
      ...openings.map((opening) => ({
        hole: true,
        points: layoutArchOutline(opening.width, opening.height).map((point) => ({
          y: opening.centerY + point.y,
          z: opening.centerZ + point.z
        }))
      }))
    ];
  }

  const notchedOuter = [outer[0]!, outer[3]!, outer[2]!, outer[1]!];
  for (let index = openings.length - 1; index >= 0; index -= 1) {
    const opening = openings[index]!;
    const outline = layoutArchOutline(opening.width, opening.height);
    for (let pointIndex = outline.length - 1; pointIndex >= 0; pointIndex -= 1) {
      const point = outline[pointIndex]!;
      notchedOuter.push({
        y: opening.centerY + point.y,
        z: opening.centerZ + point.z
      });
    }
  }
  return [{ points: notchedOuter, hole: false }];
}

export function arcadeBayPitch(width: number, parameters: ArcadeParameters): number {
  const count = clampArcadeArchCount(parameters.archCount);
  return Math.max(parameters.pierThickness, (width - parameters.pierThickness) / count);
}

export function resizeArcadeWidth(
  initialWidth: number,
  requestedWidth: number,
  parameters: ArcadeParameters,
  snapToBays: boolean,
  minimumOpeningWidth: number
): { width: number; archCount: number } {
  const initialCount = clampArcadeArchCount(parameters.archCount);
  if (!snapToBays) {
    return {
      width: Math.max(
        minimumArcadeWidth(initialCount, parameters.pierThickness, minimumOpeningWidth),
        requestedWidth
      ),
      archCount: initialCount
    };
  }

  const pitch = arcadeBayPitch(initialWidth, parameters);
  const countDelta = Math.round((requestedWidth - initialWidth) / pitch);
  const archCount = clampArcadeArchCount(initialCount + countDelta);
  return {
    width: Math.max(
      minimumArcadeWidth(archCount, parameters.pierThickness, minimumOpeningWidth),
      initialWidth + (archCount - initialCount) * pitch
    ),
    archCount
  };
}

export function resizeArcadeSupport(
  initialHeight: number,
  requestedHeight: number,
  boundarySign: -1 | 1,
  parameters: ArcadeParameters,
  minimumSupportHeight: number
): { height: number; parameters: ArcadeParameters } {
  const editsTop = boundarySign > 0 && arcadeHasTopSupport(parameters.supports);
  const editsBottom = boundarySign < 0 && arcadeHasBottomSupport(parameters.supports);
  if (!editsTop && !editsBottom) {
    return { height: requestedHeight, parameters: { ...parameters } };
  }

  const delta = requestedHeight - initialHeight;
  const key = editsTop ? "topSupportHeight" : "bottomSupportHeight";
  const nextSupportHeight = Math.max(minimumSupportHeight, parameters[key] + delta);
  return {
    height: initialHeight + nextSupportHeight - parameters[key],
    parameters: { ...parameters, [key]: nextSupportHeight }
  };
}
