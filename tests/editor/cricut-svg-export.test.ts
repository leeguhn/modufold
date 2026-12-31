import assert from "node:assert/strict";
import test from "node:test";
import {
  buildCricutSvg,
  MOUNTAIN_PERFORATION,
  perforateSegments,
  VALLEY_PERFORATION
} from "../../src/editor/cricut-svg-export.ts";
import type { TemplateGeometry } from "../../src/editor/protocol.ts";

function template(): TemplateGeometry {
  return {
    paperMeshes: [],
    panelMeshes: [{
      id: "panel-1",
      positions: [0, 0, 0, 10, 0, 0, 10, 10, 0, 0, 10, 0],
      indices: [0, 1, 2, 0, 2, 3]
    }],
    hinges: [{
      id: "hinge-1",
      kind: "hinge",
      foldSign: "INWARD",
      points: [[0, 0, 0], [0, 10, 0]]
    }],
    paperBounds: { minX: 0, minY: 0, maxX: 297, maxY: 210 },
    spineX: 148.5,
    spine: {
      id: "paper-spine",
      kind: "paper-spine",
      foldSign: "INWARD",
      points: [[148.5, 0, 0], [148.5, 210, 0]]
    }
  };
}

test("exports portrait A4 layers with continuous score paths", () => {
  const svg = buildCricutSvg(template());

  assert.match(svg, /width="210mm" height="297mm" viewBox="0 0 210 297"/);
  assert.match(svg, /id="A4_GUIDE"/);
  assert.match(svg, /id="CUT"/);
  assert.match(svg, /id="SCORE_MOUNTAIN"/);
  assert.match(svg, /id="SCORE_SPINE"/);
  assert.doesNotMatch(svg, /stroke-dasharray/);
});

test("removes a hinge from the cut layer instead of cutting and scoring it", () => {
  const svg = buildCricutSvg(template());
  const cutLayer = svg.match(/<g id="CUT"[^>]*><path d="([^"]+)"/u)?.[1] ?? "";
  const mountainLayer = svg.match(/<g id="SCORE_MOUNTAIN"[^>]*><path d="([^"]+)"/u)?.[1] ?? "";

  assert.doesNotMatch(cutLayer, /M 0 0 L 10 0/);
  assert.match(mountainLayer, /M 0 0 L 10 0/);
});

test("rejects non-A4 template coordinates rather than silently scaling them", () => {
  const invalid = template();
  invalid.paperBounds.maxX = 200;

  assert.throws(() => buildCricutSvg(invalid), /requires an A4 template/);
});

test("unions partially overlapping panel boundaries into one cut pass", () => {
  const overlapping = template();
  overlapping.panelMeshes.push({
    id: "panel-2",
    positions: [10, 0, 0, 20, 0, 0, 20, 10, 0, 10, 10, 0],
    indices: [0, 1, 2, 0, 2, 3]
  });

  const svg = buildCricutSvg(overlapping);
  const cutLayer = svg.match(/<g id="CUT"[^>]*><path d="([^"]+)"/u)?.[1] ?? "";
  const horizontalSharedBoundary = cutLayer.match(/M 0 10 L 10 10/g) ?? [];

  assert.equal(horizontalSharedBoundary.length, 1);
});

test("perforated export cuts fold lines as dashes and dots instead of score layers", () => {
  const svg = buildCricutSvg(template(), { foldLines: "perforate" });

  assert.match(svg, /id="CUT"/);
  assert.match(svg, /id="PERFORATE_MOUNTAIN" fill="none" stroke="#000000"/);
  assert.match(svg, /id="PERFORATE_SPINE" fill="none" stroke="#000000"/);
  assert.doesNotMatch(svg, /id="SCORE_/);
  // The 10 mm mountain hinge is still excluded from the continuous cut layer.
  const cut = svg.match(/id="CUT"[^>]*><path d="([^"]*)"/)?.[1] ?? "";
  assert.doesNotMatch(cut, /M 0 0 L 10 0/);
});

test("perforation is centered and leaves both ends of a fold uncut", () => {
  // 10 mm line, 2 mm cuts with 1 mm bridges: three cuts spanning 8 mm, 1 mm uncut at each end.
  const dashes = perforateSegments([[[0, 0], [10, 0]]], MOUNTAIN_PERFORATION);
  assert.equal(dashes.length, 3);
  assert.deepEqual(dashes.map(([first, second]) => [first[0], second[0]]), [[1, 3], [4, 6], [7, 9]]);
});

test("a fold too short for one cut between two bridges stays uncut", () => {
  assert.deepEqual(perforateSegments([[[0, 0], [2.5, 0]]], MOUNTAIN_PERFORATION), []);
  assert.equal(perforateSegments([[[0, 0], [0, 10]]], VALLEY_PERFORATION).length, 5);
});
