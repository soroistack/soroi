import type { Viewport } from "~/features/editor/editor-store";

type Anchor = { x: number; y: number };

// Eases the viewport towards a target, one step per animation frame, like Figma's zoom.
// Zoom moves in log space around an anchor, so the point under the cursor stays put.
export function createViewportMotion(input: {
  get: () => Viewport;
  set: (viewport: Viewport, moving: boolean) => void;
}) {
  let target: Viewport | null = null;
  let anchor: Anchor | null = null;
  let frame: number | null = null;

  function step() {
    frame = null;
    if (!target) return;
    const current = input.get();
    // Each frame covers this share of the way. Higher is snappier.
    const share = 0.3;
    const zoom = current.zoom * Math.pow(target.zoom / current.zoom, share);
    let x: number;
    let y: number;
    if (anchor) {
      const worldX = (anchor.x - target.x) / target.zoom;
      const worldY = (anchor.y - target.y) / target.zoom;
      x = anchor.x - worldX * zoom;
      y = anchor.y - worldY * zoom;
    } else {
      x = current.x + (target.x - current.x) * share;
      y = current.y + (target.y - current.y) * share;
    }
    const done =
      Math.abs(zoom / target.zoom - 1) < 0.002 &&
      Math.abs(x - target.x) < 0.5 &&
      Math.abs(y - target.y) < 0.5;
    if (done) {
      input.set(target, false);
      target = null;
      anchor = null;
      return;
    }
    input.set({ x, y, zoom }, true);
    frame = requestAnimationFrame(step);
  }

  function start() {
    if (frame === null) frame = requestAnimationFrame(step);
  }

  return {
    // Zooms by `factor` around a point in canvas pixels. Repeated calls stack on the target.
    zoomAt(factor: number, x: number, y: number) {
      const current = input.get();
      const zoom = Math.min(
        16,
        Math.max(0.05, (target ?? current).zoom * factor),
      );
      // The point under the cursor now is the one that must stay under it, so a zoom
      // that starts mid-animation does not jump.
      const worldX = (x - current.x) / current.zoom;
      const worldY = (y - current.y) / current.zoom;
      target = { zoom, x: x - worldX * zoom, y: y - worldY * zoom };
      anchor = { x, y };
      start();
    },
    // Trackpads send many small deltas, which apply at once. Mouse wheel notches glide.
    panBy(dx: number, dy: number, smooth: boolean) {
      if (!smooth && !target) {
        const current = input.get();
        input.set({ ...current, x: current.x - dx, y: current.y - dy }, false);
        return;
      }
      const base = target ?? input.get();
      target = { ...base, x: base.x - dx, y: base.y - dy };
      anchor = null;
      start();
    },
    animateTo(viewport: Viewport) {
      target = viewport;
      anchor = null;
      start();
    },
    stop() {
      if (frame !== null) cancelAnimationFrame(frame);
      frame = null;
      target = null;
      anchor = null;
    },
  };
}

// Mouse wheels report big steps; trackpads and pinch report small ones.
export function wheelDelta(event: WheelEvent, axis: "x" | "y") {
  const raw = axis === "x" ? event.deltaX : event.deltaY;
  return event.deltaMode === 1
    ? raw * 16
    : event.deltaMode === 2
      ? raw * 400
      : raw;
}
