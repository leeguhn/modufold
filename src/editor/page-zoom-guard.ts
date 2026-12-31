/**
 * Stops the browser from zooming the page with a trackpad pinch.
 *
 * A pinch arrives as a wheel event with ctrlKey set (Chrome, Firefox, Edge)
 * or as gesture events (Safari). Once the page is zoomed, the 3D viewport
 * fills the window and swallows the wheel events, so there is no way back.
 * Cancelling these events keeps the page at its own scale; the viewport's
 * camera still receives them and zooms the scene.
 */
export function installPageZoomGuard(target: EventTarget): void {
  const cancel = (event: Event): void => event.preventDefault();
  target.addEventListener(
    "wheel",
    (event) => {
      if ((event as WheelEvent).ctrlKey) event.preventDefault();
    },
    { capture: true, passive: false }
  );
  for (const type of ["gesturestart", "gesturechange", "gestureend"]) {
    target.addEventListener(type, cancel, { capture: true, passive: false });
  }
}
