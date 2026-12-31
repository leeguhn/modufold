import assert from "node:assert/strict";
import test from "node:test";
import type { FittedCut } from "../../src/engine/input.ts";
import { buildPaper, cutHostWall, hostOnlyPaper } from "../../src/engine/paper.ts";
import { area, bounds } from "../../src/engine/polygon.ts";

const fitted = (partial: Partial<FittedCut>): FittedCut => ({
  id: "c", primitive: "rectangle-cut", target: "host-wall", x: 0, y: 0, z: 0, width: 10, height: 10, rise: 0, ...partial
});

test("the paper is the sheet minus the popup outline", () => {
  const paper = buildPaper([[[[[-30, -30], [10, -30], [10, 30], [-30, 30], [-30, -30]]]]]);
  assert.equal(area(paper.flat), 297 * 210 - 40 * 60);
  assert.deepEqual(paper.bounds, { minX: -148.5, minY: -105, maxX: 148.5, maxY: 105 });
  assert.equal(area(paper.front), 148.5 * 210 - 10 * 60);
  assert.equal(area(paper.back), 148.5 * 210 - 30 * 60);
});

test("a popup spanning the sheet along the fold splits it", () => {
  assert.throws(() => buildPaper([[[[[-30, -105], [10, -105], [10, 105], [-30, 105], [-30, -105]]]]]),
    { message: "The popup opening splits the host sheet into 2 pieces. A module spans the full sheet along the fold; shorten it to leave paper at both ends." });
});

test("a popup larger than the sheet does not fit", () => {
  assert.throws(() => buildPaper([[[[[-30, -30], [160, -30], [160, 30], [-30, 30], [-30, -30]]]]]),
    { message: "The flattened popup geometry does not fit inside the host sheet." });
});

test("a host-wall cut opens the back half", () => {
  const paper = hostOnlyPaper();
  assert.equal(area(paper.flat), 297 * 210);
  const cut = cutHostWall(paper.back, fitted({ y: 60, z: 60, width: 20, height: 30 }));
  assert.equal(area(cut), 148.5 * 210 - 600);
  const hole = cut[0]![1]!;
  assert.deepEqual(bounds([[hole]]), [-75, 50, -45, 70]);
});

test("a host-wall cut that misses the paper changes nothing", () => {
  const paper = hostOnlyPaper();
  assert.equal(cutHostWall(paper.front, fitted({ y: 60, z: 60, width: 20, height: 30 })), paper.front);
});
