import assert from "node:assert/strict";
import test from "node:test";
import { runKirigamiEngine } from "../../src/engine/index.ts";
import { layoutEqualStair, type QuarterTurn } from "../../src/editor/stair-module.ts";
import type { KirigamiRequest, SemanticBox } from "../../src/editor/protocol.ts";
import {
  TEMPLATE_AXIS_DIRECTION,
  sheetPointFromTemplate,
  sheetPointFromWorld,
  templateFromSheetPoint,
  templatePanelNormalAxis,
  templateSideBoundary,
  templateSolidAtPoint,
  templateStairSideBoundary,
  templateUnitsPerRenderedPixel,
  worldBoundaryToLocal,
  type TemplateFrame,
  type TemplateSolid
} from "../../src/editor/template-interaction.ts";

const frame: TemplateFrame = { baseX: -260, baseZ: 0, centerY: 50, inputScale: 0.4330347938134548 };

function solid(id: string, x: [number, number], y: [number, number], z: [number, number]): TemplateSolid {
  return { id, min: { x: x[0], y: y[0], z: z[0] }, max: { x: x[1], y: y[1], z: z[1] } };
}

function request(solids: TemplateSolid[]): KirigamiRequest {
  return {
    protocolVersion: "0.1",
    units: "millimeters",
    cuts: [],
    solids: solids.map(({ id, min, max }): SemanticBox => ({
      id,
      primitive: "box",
      size: [max.x - min.x, max.y - min.y, max.z - min.z],
      transform: {
        position: [(min.x + max.x) / 2, (min.y + max.y) / 2, (min.z + max.z) / 2],
        rotationDegrees: [0, 0, 0]
      }
    })),
    engine: {
      axisOrder: "XZ",
      baseX: frame.baseX,
      baseZ: frame.baseZ,
      paperCenterY: frame.centerY,
      inputScale: frame.inputScale,
      foldAngleDegrees: 90,
      angularToleranceDegrees: 5,
      minimumArea: 0
    }
  };
}

function flatten(solids: TemplateSolid[]) {
  const response = runKirigamiEngine(request(solids));
  assert.ok(response.ok && "engineResult" in response && response.engineResult, "the engine must accept the scene");
  return response.engineResult.template.panelMeshes.map((mesh) => {
    const points = Array.from({ length: mesh.positions.length / 3 }, (_, index) =>
      sheetPointFromTemplate(mesh.positions[index * 3]!, -mesh.positions[index * 3 + 1]!, frame));
    const down = points.map((point) => point.down);
    const across = points.map((point) => point.across);
    return {
      normal: templatePanelNormalAxis(mesh.id)!,
      sourceIds: mesh.sourceIds ?? [],
      triangles: Array.from({ length: mesh.indices.length / 3 }, (_, index) => {
        const corners = [0, 1, 2].map((corner) => points[mesh.indices[index * 3 + corner]!]!);
        return {
          across: corners.reduce((sum, point) => sum + point.across, 0) / 3,
          down: corners.reduce((sum, point) => sum + point.down, 0) / 3
        };
      }),
      top: Math.min(...down),
      bottom: Math.max(...down),
      left: Math.min(...across),
      right: Math.max(...across)
    };
  });
}

function stairSolids(turns: QuarterTurn): TemplateSolid[] {
  return layoutEqualStair({
    min: { x: -200, y: -40, z: 0 }, width: 70, runRise: 100, landingLength: 30,
    baseHeight: 20, stepCount: 4, orientationQuarterTurns: turns
  }).map((step) => solid(
    `step-${step.stepIndex}`,
    [step.position.x - step.size.x / 2, step.position.x + step.size.x / 2],
    [step.position.y - step.size.y / 2, step.position.y + step.size.y / 2],
    [step.position.z - step.size.z / 2, step.position.z + step.size.z / 2]
  ));
}

const near = (actual: number, expected: number) =>
  assert.ok(Math.abs(actual - expected) < 1e-3, `${actual} should be ${expected}`);

test("each engine panel moves the way its axis points on the sheet", () => {
  const base = solid("A", [-200, -130], [-20, 110], [60, 140]);
  const before = flatten([base]);
  const front = before.find((panel) => panel.normal === "x")!;
  const top = before.find((panel) => panel.normal === "z")!;

  const deeper = flatten([{ ...base, max: { ...base.max, x: base.max.x + 20 } }]);
  const movedFront = deeper.find((panel) => panel.normal === "x")!;
  assert.deepEqual(TEMPLATE_AXIS_DIRECTION.x, { x: 0, y: 1 });
  near(movedFront.top - front.top, 20);
  near(movedFront.bottom - front.bottom, 20);
  near(movedFront.left, front.left);

  const taller = flatten([{ ...base, max: { ...base.max, z: base.max.z + 20 } }]);
  const movedTop = taller.find((panel) => panel.normal === "z")!;
  assert.deepEqual(TEMPLATE_AXIS_DIRECTION.z, { x: 0, y: -1 });
  near(movedTop.top - top.top, -20);
  near(movedTop.bottom - top.bottom, -20);
  near(movedTop.right, top.right);

  const wider = flatten([{ ...base, max: { ...base.max, y: base.max.y + 20 } }]);
  assert.deepEqual(TEMPLATE_AXIS_DIRECTION.y, { x: 1, y: 0 });
  for (const panel of wider) {
    near(panel.right, base.max.y + 20);
    near(panel.left, base.min.y);
  }
});

test("a world corner lands where the engine draws it, and converts back", () => {
  const [front] = flatten([solid("A", [-200, -130], [-20, 110], [60, 140])]).filter((panel) => panel.normal === "x");
  near(sheetPointFromWorld({ x: -130, y: -20, z: 140 }, frame).down, front!.top);
  near(sheetPointFromWorld({ x: -130, y: -20, z: 0 }, frame).down, front!.bottom);
  const drawn = templateFromSheetPoint({ across: 12, down: -34 }, frame);
  const back = sheetPointFromTemplate(drawn.x, drawn.y, frame);
  near(back.across, 12);
  near(back.down, -34);
});

const SCENES: Record<string, TemplateSolid[]> = {
  "flush boxes": [solid("A", [-260, -170], [-60, 40], [0, 120]), solid("B", [-260, -170], [40, 140], [0, 120])],
  "stacked boxes": [solid("A", [-260, -130], [-40, 110], [0, 80]), solid("B", [-260, -190], [0, 90], [80, 180])],
  "stacked with one front": [solid("A", [-260, -170], [-60, 40], [0, 80]), solid("B", [-260, -170], [-60, 40], [80, 160])],
  "stair 0": stairSolids(0),
  "stair 90": stairSolids(1),
  "stair 180": stairSolids(2)
};

for (const [name, solids] of Object.entries(SCENES)) {
  test(`every spot on every panel names a source whose own face is there: ${name}`, () => {
    for (const panel of flatten(solids)) {
      const candidates = solids.filter((item) => panel.sourceIds.includes(item.id));
      for (const spot of panel.triangles) {
        const found = templateSolidAtPoint(panel.normal, spot, candidates, frame);
        assert.ok(found, `${panel.normal}+ panel at ${JSON.stringify(spot)}`);
        assert.ok(spot.across >= found.min.y - 1e-3 && spot.across <= found.max.y + 1e-3);
      }
    }
  });
}

test("a panel merged from flush modules resolves to the module under the pointer", () => {
  const solids = SCENES["flush boxes"]!;
  const front = { down: 90 - 60 };
  assert.equal(templateSolidAtPoint("x", { across: 0, ...front }, solids, frame)?.id, "A");
  assert.equal(templateSolidAtPoint("x", { across: 100, ...front }, solids, frame)?.id, "B");
  const stacked = SCENES["stacked with one front"]!;
  assert.equal(templateSolidAtPoint("x", { across: 0, down: 90 - 40 }, stacked, frame)?.id, "A");
  assert.equal(templateSolidAtPoint("x", { across: 0, down: 90 - 120 }, stacked, frame)?.id, "B");
  assert.equal(templateSolidAtPoint("x", { across: 300, down: 0 }, solids, frame), null);
});

test("a vertical template line is a handle only on a module's own Y boundary", () => {
  const box = solid("A", [-260, -170], [-20, 110], [0, 140]);
  assert.equal(templateSideBoundary(-20, box), -1);
  assert.equal(templateSideBoundary(110, box), 1);
  assert.equal(templateSideBoundary(45, box), null);
});

test("stair lines between the ends move with the risers", () => {
  const envelope = { min: { y: -40 }, max: { y: 90 } };
  assert.equal(templateStairSideBoundary(-40, envelope, 0, false), -1);
  assert.equal(templateStairSideBoundary(90, envelope, 0, false), 1);
  assert.equal(templateStairSideBoundary(10, envelope, 0, false), -1);
  assert.equal(templateStairSideBoundary(10, envelope, 2, false), 1);
  assert.equal(templateStairSideBoundary(10, envelope, 1, false), null);
  assert.equal(templateStairSideBoundary(10, envelope, 0, true), null);
  assert.equal(templateStairSideBoundary(-40, envelope, 0, true), -1);
});

test("a world face of a rotated box resizes the local dimension lying along it", () => {
  assert.deepEqual(worldBoundaryToLocal("x", 1, 0), { axis: "x", sign: 1 });
  assert.deepEqual(worldBoundaryToLocal("x", 1, 1), { axis: "y", sign: -1 });
  assert.deepEqual(worldBoundaryToLocal("y", 1, 1), { axis: "x", sign: 1 });
  assert.deepEqual(worldBoundaryToLocal("x", 1, 2), { axis: "x", sign: -1 });
  assert.deepEqual(worldBoundaryToLocal("y", -1, 2), { axis: "y", sign: 1 });
  assert.deepEqual(worldBoundaryToLocal("x", 1, 3), { axis: "y", sign: 1 });
  assert.deepEqual(worldBoundaryToLocal("z", 1, 1), { axis: "z", sign: 1 });
});

test("letterboxed A4 templates use the uniform SVG meet scale", () => {
  const unitsPerPixel = templateUnitsPerRenderedPixel(544, 604.8, 210, 297);
  assert.ok(Math.abs(unitsPerPixel - 297 / 604.8) < 1e-12);
});
