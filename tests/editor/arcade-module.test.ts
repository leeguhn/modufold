import assert from "node:assert/strict";
import test from "node:test";
import {
  layoutArcadeOpenings,
  layoutArcadeProfileLoops,
  resizeArcadeSupport,
  resizeArcadeWidth,
  type ArcadeParameters
} from "../../src/editor/arcade-module.ts";

const parameters: ArcadeParameters = {
  archCount: 3,
  pierThickness: 10,
  supports: "none",
  topSupportHeight: 10,
  bottomSupportHeight: 10
};

test("lays out equal arcade openings between equal piers", () => {
  const openings = layoutArcadeOpenings(160, 100, parameters, 1);
  assert.equal(openings.length, 3);
  assert.deepEqual(openings.map((opening) => opening.width), [40, 40, 40]);
  assert.deepEqual(openings.map((opening) => opening.centerY), [-50, 0, 50]);
  assert.equal(openings[0]!.height, 90);
  assert.equal(openings[0]!.rise, 20);
});

test("locked side resize adds and removes complete bays", () => {
  const expanded = resizeArcadeWidth(160, 214, parameters, true, 1);
  assert.deepEqual(expanded, { width: 210, archCount: 4 });
  const contracted = resizeArcadeWidth(160, 108, parameters, true, 1);
  assert.deepEqual(contracted, { width: 110, archCount: 2 });
});

test("unlocked side resize changes span without changing arch count", () => {
  assert.deepEqual(
    resizeArcadeWidth(160, 185, parameters, false, 1),
    { width: 185, archCount: 3 }
  );
});

test("top and bottom support faces edit their own support thickness", () => {
  const supported: ArcadeParameters = { ...parameters, supports: "both" };
  const top = resizeArcadeSupport(100, 125, 1, supported, 1);
  assert.equal(top.height, 125);
  assert.equal(top.parameters.topSupportHeight, 35);
  assert.equal(top.parameters.bottomSupportHeight, 10);

  const bottom = resizeArcadeSupport(100, 118, -1, supported, 1);
  assert.equal(bottom.height, 118);
  assert.equal(bottom.parameters.topSupportHeight, 10);
  assert.equal(bottom.parameters.bottomSupportHeight, 28);
});

test("unsupported vertical face changes arcade height without inventing a support", () => {
  const resized = resizeArcadeSupport(100, 125, 1, parameters, 1);
  assert.equal(resized.height, 125);
  assert.equal(resized.parameters.topSupportHeight, 10);
  assert.equal(resized.parameters.supports, "none");
});

test("bottom support profile edges stop at each pier", () => {
  const supported: ArcadeParameters = { ...parameters, supports: "bottom" };
  const openings = layoutArcadeOpenings(160, 100, supported, 1);
  const loops = layoutArcadeProfileLoops(160, 100, supported, 1);

  assert.equal(loops.length, 4);
  assert.equal(loops[0]!.hole, false);
  loops.slice(1).forEach((loop, index) => {
    const opening = openings[index]!;
    const first = loop.points[0]!;
    const last = loop.points.at(-1)!;
    assert.equal(loop.hole, true);
    assert.equal(first.z, last.z);
    assert.equal(first.y, opening.centerY - opening.width / 2);
    assert.equal(last.y, opening.centerY + opening.width / 2);
  });
});
