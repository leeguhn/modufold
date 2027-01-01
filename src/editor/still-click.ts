/** How far the pointer may drift, in pixels, and still count as a click rather than an orbit or a drag. */
export const STILL_CLICK_TOLERANCE = 4;

interface PointerSample { pointerId: number; clientX: number; clientY: number }

/**
 * Runs an action when a press is released without having moved. The action is
 * chosen at the press, so it can depend on what the press then changes.
 * Any drag, or a second finger, drops it.
 */
export class StillClick {
  private pending: { start: PointerSample; action: () => void } | null = null;

  press(event: PointerSample, action: (() => void) | null): void {
    const secondPointer = this.pending && this.pending.start.pointerId !== event.pointerId;
    this.pending = action && !secondPointer
      ? { start: { pointerId: event.pointerId, clientX: event.clientX, clientY: event.clientY }, action }
      : null;
  }

  move(event: PointerSample): void {
    const start = this.pending?.start;
    if (!start || start.pointerId !== event.pointerId) return;
    if (Math.hypot(event.clientX - start.clientX, event.clientY - start.clientY) > STILL_CLICK_TOLERANCE) this.pending = null;
  }

  release(event: PointerSample): void {
    this.move(event);
    if (this.pending?.start.pointerId !== event.pointerId) return;
    const { action } = this.pending;
    this.pending = null;
    action();
  }

  cancel(): void {
    this.pending = null;
  }
}
