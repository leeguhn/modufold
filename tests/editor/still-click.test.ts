import assert from "node:assert/strict";
import test from "node:test";
import { StillClick } from "../../src/editor/still-click.ts";

const at = (clientX: number, clientY = 0, pointerId = 1) => ({ pointerId, clientX, clientY });

function setup() {
  const click = new StillClick();
  const count = { runs: 0 };
  return { click, count, action: () => { count.runs += 1; } };
}

test("a press released in place is a click, even with a slight wobble", () => {
  const { click, count, action } = setup();
  click.press(at(10), action);
  click.move(at(12));
  click.release(at(11));
  click.release(at(11));
  assert.equal(count.runs, 1);
});

test("an orbit is not a click, even when it ends where it began", () => {
  const { click, count, action } = setup();
  click.press(at(10), action);
  click.move(at(60));
  click.move(at(10));
  click.release(at(10));
  assert.equal(count.runs, 0);
});

test("a pinch or a cancelled press is not a click", () => {
  const { click, count, action } = setup();
  click.press(at(10), action);
  click.press(at(80, 0, 2), action);
  click.release(at(80, 0, 2));
  click.release(at(10));
  click.press(at(10), action);
  click.cancel();
  click.release(at(10));
  assert.equal(count.runs, 0);
});
