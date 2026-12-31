import type { KirigamiRequest, TemplateGeometry } from "./protocol.ts";
import { A4_LONG_MM, A4_SHORT_MM } from "./wall-guide.ts";

export function isEmptyKirigamiRequest(request: KirigamiRequest): boolean {
  const hostCuts = request.cuts?.some((cut) => cut.target === "host-wall") ?? false;
  return request.solids.length === 0 && !hostCuts;
}

export function createEmptyA4Template(): TemplateGeometry {
  const spineX = A4_LONG_MM / 2;
  return {
    paperMeshes: [],
    panelMeshes: [],
    hinges: [],
    paperBounds: {
      minX: 0,
      minY: 0,
      maxX: A4_LONG_MM,
      maxY: A4_SHORT_MM
    },
    spineX,
    spine: {
      id: "paper-spine",
      kind: "paper-spine",
      foldSign: "INWARD",
      points: [
        [spineX, 0, 0],
        [spineX, A4_SHORT_MM, 0]
      ]
    }
  };
}
