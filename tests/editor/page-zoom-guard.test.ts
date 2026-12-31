import assert from "node:assert/strict";
import test from "node:test";
import { installPageZoomGuard } from "../../src/editor/page-zoom-guard.ts";

function wheel(ctrlKey: boolean): Event {
  const event = new Event("wheel", { cancelable: true });
  Object.defineProperty(event, "ctrlKey", { value: ctrlKey });
  return event;
}

test("a pinch (ctrl + wheel) never zooms the page", () => {
  const page = new EventTarget();
  installPageZoomGuard(page);
  const pinch = wheel(true);
  page.dispatchEvent(pinch);
  assert.equal(pinch.defaultPrevented, true);
});

test("plain scrolling is left alone", () => {
  const page = new EventTarget();
  installPageZoomGuard(page);
  const scroll = wheel(false);
  page.dispatchEvent(scroll);
  assert.equal(scroll.defaultPrevented, false);
});

test("Safari pinch gestures never zoom the page", () => {
  const page = new EventTarget();
  installPageZoomGuard(page);
  for (const type of ["gesturestart", "gesturechange", "gestureend"]) {
    const gesture = new Event(type, { cancelable: true });
    page.dispatchEvent(gesture);
    assert.equal(gesture.defaultPrevented, true, type);
  }
});
