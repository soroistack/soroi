import { HEAD_H, HEAD_W, ROW_H } from "~/features/grid/geometry";

// The phone grid is one canvas that scrolls and zooms: a content point p shows at zoom * (p + HEAD - scroll).
// These run on the UI thread inside gestures, so they are worklets.

export type Window = { r0: number; r1: number; c0: number; c1: number };

/** The column under content x, by binary search in the column edges. Clamped to the columns there are. */
export function colAt(edges: number[], x: number) {
  "worklet";
  let lo = 0;
  let hi = edges.length - 2;
  if (hi < 0) return 0;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (edges[mid]! <= x) lo = mid;
    else hi = mid - 1;
  }
  return lo;
}

export function rowAt(y: number, rows: number) {
  "worklet";
  return Math.max(0, Math.min(rows - 1, Math.floor(y / ROW_H)));
}

/** The content point under a point of the grid view. Negative inside the headers. */
export function contentPoint(
  x: number,
  y: number,
  scrollX: number,
  scrollY: number,
  zoom: number,
) {
  "worklet";
  return { x: scrollX + x / zoom - HEAD_W, y: scrollY + y / zoom - HEAD_H };
}

/** The rows and columns in view, plus `pad` screens around them so small scrolls draw nothing new. */
export function windowOf(
  scrollX: number,
  scrollY: number,
  zoom: number,
  width: number,
  height: number,
  edges: number[],
  rows: number,
  pad: number,
): Window {
  "worklet";
  const w = Math.max(0, width / zoom - HEAD_W);
  const h = Math.max(0, height / zoom - HEAD_H);
  return {
    r0: rowAt(scrollY - h * pad, rows),
    r1: rowAt(scrollY + h * (1 + pad), rows),
    c0: colAt(edges, scrollX - w * pad),
    c1: colAt(edges, scrollX + w * (1 + pad)),
  };
}

export function covers(outer: Window, inner: Window) {
  "worklet";
  return (
    outer.r0 <= inner.r0 &&
    outer.r1 >= inner.r1 &&
    outer.c0 <= inner.c0 &&
    outer.c1 >= inner.c1
  );
}

/**
 * The transform that shows a layer of `size` at zoom * (p + offset). Views scale around their centre,
 * so the shift makes up for that.
 */
export function layerShift(offset: number, size: number, zoom: number) {
  "worklet";
  return zoom * offset - (size / 2) * (1 - zoom);
}

/** The largest scroll that still fills the view with content. */
export function maxScroll(
  content: number,
  view: number,
  head: number,
  zoom: number,
) {
  "worklet";
  return Math.max(0, content - (view / zoom - head));
}
