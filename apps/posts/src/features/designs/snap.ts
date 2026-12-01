// Geometry for the editor, in pixels of the size being edited.

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

// A line to draw where an edge or center snapped.
export interface Guide {
  axis: "x" | "y";
  pos: number;
  from: number;
  to: number;
}

export type Side = "top" | "bottom" | "left" | "right";

// A gap from a rect to its neighbor or to the canvas edge on one side.
export interface Gap {
  side: Side;
  value: number;
  // The line the gap covers: along y for top and bottom, along x for left and right.
  from: number;
  to: number;
  // Where the line sits across: an x for top and bottom, a y for left and right.
  at: number;
}

interface Canvas {
  w: number;
  h: number;
}

function overlapsX(a: Rect, b: Rect) {
  return a.x < b.x + b.w && b.x < a.x + a.w;
}

function overlapsY(a: Rect, b: Rect) {
  return a.y < b.y + b.h && b.y < a.y + a.h;
}

function lines(rect: Rect, axis: "x" | "y") {
  return axis === "x"
    ? [rect.x, rect.x + rect.w / 2, rect.x + rect.w]
    : [rect.y, rect.y + rect.h / 2, rect.y + rect.h];
}

// Snaps edges and centers on one axis to the canvas and to other rects.
function snapAxis(
  moving: Rect,
  others: Rect[],
  canvas: Canvas,
  axis: "x" | "y",
  threshold: number,
): { delta: number; guides: Guide[] } {
  const size = axis === "x" ? canvas.w : canvas.h;
  const targets: { pos: number; rect: Rect | null }[] = [
    { pos: 0, rect: null },
    { pos: size / 2, rect: null },
    { pos: size, rect: null },
    ...others.flatMap((rect) =>
      lines(rect, axis).map((pos) => ({ pos, rect })),
    ),
  ];
  let best: { delta: number; pos: number; rects: (Rect | null)[] } | null =
    null;
  for (const line of lines(moving, axis)) {
    for (const target of targets) {
      const delta = target.pos - line;
      if (Math.abs(delta) > threshold) continue;
      if (!best || Math.abs(delta) < Math.abs(best.delta) - 0.01) {
        best = { delta, pos: target.pos, rects: [target.rect] };
      } else if (
        Math.abs(delta - best.delta) < 0.01 &&
        target.pos === best.pos
      ) {
        best.rects.push(target.rect);
      }
    }
  }
  if (!best) return { delta: 0, guides: [] };
  const moved =
    axis === "x"
      ? { ...moving, x: moving.x + best.delta }
      : { ...moving, y: moving.y + best.delta };
  // The guide spans the moving rect and what it lined up with, or the whole canvas.
  const span = best.rects.some((rect) => rect === null)
    ? [0, axis === "x" ? canvas.h : canvas.w]
    : spanOf([moved, ...(best.rects as Rect[])], axis === "x" ? "y" : "x");
  return {
    delta: best.delta,
    guides: [{ axis, pos: best.pos, from: span[0]!, to: span[1]! }],
  };
}

function spanOf(rects: Rect[], axis: "x" | "y") {
  const starts = rects.map((rect) => (axis === "x" ? rect.x : rect.y));
  const ends = rects.map((rect) =>
    axis === "x" ? rect.x + rect.w : rect.y + rect.h,
  );
  return [Math.min(...starts), Math.max(...ends)];
}

// Gaps between neighbors that already exist, so a dragged rect can match one.
function existingGaps(others: Rect[], axis: "x" | "y") {
  const gaps: number[] = [];
  for (const a of others) {
    let nearest: number | null = null;
    for (const b of others) {
      if (a === b) continue;
      if (axis === "y" && overlapsX(a, b) && b.y >= a.y + a.h) {
        const gap = b.y - (a.y + a.h);
        nearest = nearest === null ? gap : Math.min(nearest, gap);
      }
      if (axis === "x" && overlapsY(a, b) && b.x >= a.x + a.w) {
        const gap = b.x - (a.x + a.w);
        nearest = nearest === null ? gap : Math.min(nearest, gap);
      }
    }
    if (nearest !== null && nearest > 0) gaps.push(nearest);
  }
  return gaps;
}

// The nearest neighbor on each side, or the canvas edge when nothing is there.
export function neighborGaps(
  rect: Rect,
  others: Rect[],
  canvas: Canvas,
): Gap[] {
  const above = others
    .filter((o) => overlapsX(o, rect) && o.y + o.h <= rect.y + 0.5)
    .sort((a, b) => b.y + b.h - (a.y + a.h))[0];
  const below = others
    .filter((o) => overlapsX(o, rect) && o.y >= rect.y + rect.h - 0.5)
    .sort((a, b) => a.y - b.y)[0];
  const left = others
    .filter((o) => overlapsY(o, rect) && o.x + o.w <= rect.x + 0.5)
    .sort((a, b) => b.x + b.w - (a.x + a.w))[0];
  const right = others
    .filter((o) => overlapsY(o, rect) && o.x >= rect.x + rect.w - 0.5)
    .sort((a, b) => a.x - b.x)[0];
  const midX = rect.x + rect.w / 2;
  const midY = rect.y + rect.h / 2;
  const top = above ? above.y + above.h : 0;
  const bottom = below ? below.y : canvas.h;
  const start = left ? left.x + left.w : 0;
  const end = right ? right.x : canvas.w;
  const gaps: Gap[] = [
    { side: "top", value: rect.y - top, from: top, to: rect.y, at: midX },
    {
      side: "bottom",
      value: bottom - (rect.y + rect.h),
      from: rect.y + rect.h,
      to: bottom,
      at: midX,
    },
    { side: "left", value: rect.x - start, from: start, to: rect.x, at: midY },
    {
      side: "right",
      value: end - (rect.x + rect.w),
      from: rect.x + rect.w,
      to: end,
      at: midY,
    },
  ];
  return gaps.filter((gap) => gap.value > 0.5);
}

// Moves a rect so the gap on one side becomes `value`.
export function withGap(rect: Rect, gap: Gap, value: number): Rect {
  const diff = value - gap.value;
  if (gap.side === "top") return { ...rect, y: rect.y + diff };
  if (gap.side === "bottom") return { ...rect, y: rect.y - diff };
  if (gap.side === "left") return { ...rect, x: rect.x + diff };
  return { ...rect, x: rect.x - diff };
}

// Snaps a dragged rect: edges and centers first, then gaps that match existing ones.
export function snapMove(
  moving: Rect,
  others: Rect[],
  canvas: Canvas,
  threshold: number,
): { dx: number; dy: number; guides: Guide[]; gaps: Gap[] } {
  const x = snapAxis(moving, others, canvas, "x", threshold);
  const y = snapAxis(moving, others, canvas, "y", threshold);
  let dx = x.delta;
  let dy = y.delta;
  const placed = () => ({ ...moving, x: moving.x + dx, y: moving.y + dy });
  const gaps = neighborGaps(placed(), others, canvas);
  const matched: Gap[] = [];
  for (const axis of ["y", "x"] as const) {
    if ((axis === "y" ? y.guides : x.guides).length > 0) continue;
    const known = existingGaps(others, axis);
    const sides =
      axis === "y"
        ? (["top", "bottom"] as const)
        : (["left", "right"] as const);
    for (const side of sides) {
      const gap = gaps.find((item) => item.side === side);
      // Only gaps to real neighbors count; the canvas edge is not a spacing to repeat.
      const isEdge =
        !gap ||
        (side === "top" && gap.from === 0) ||
        (side === "left" && gap.from === 0) ||
        (side === "bottom" && gap.to === canvas.h) ||
        (side === "right" && gap.to === canvas.w);
      if (!gap || isEdge) continue;
      const target = known.find(
        (value) => Math.abs(value - gap.value) <= threshold,
      );
      if (target === undefined) continue;
      const shift =
        side === "top" || side === "left"
          ? target - gap.value
          : gap.value - target;
      if (axis === "y") dy += shift;
      else dx += shift;
      matched.push({ ...gap, value: target });
      break;
    }
  }
  const final = neighborGaps(placed(), others, canvas).filter((gap) =>
    matched.some((item) => item.side === gap.side),
  );
  return { dx, dy, guides: [...x.guides, ...y.guides], gaps: final };
}

// Spreads rects evenly between the first and the last, keeping their order.
export function distribute(rects: Rect[], axis: "x" | "y"): Rect[] {
  if (rects.length < 3) return rects;
  const key = axis === "x" ? "x" : "y";
  const size = axis === "x" ? "w" : "h";
  const sorted = [...rects].sort((a, b) => a[key] - b[key]);
  const first = sorted[0]!;
  const last = sorted[sorted.length - 1]!;
  const total = sorted.reduce((sum, rect) => sum + rect[size], 0);
  const gap =
    (last[key] + last[size] - first[key] - total) / (sorted.length - 1);
  let cursor = first[key];
  const placed = new Map<Rect, Rect>();
  for (const rect of sorted) {
    placed.set(rect, { ...rect, [key]: cursor });
    cursor += rect[size] + gap;
  }
  return rects.map((rect) => placed.get(rect)!);
}

export type Alignment =
  | "left"
  | "center"
  | "right"
  | "top"
  | "middle"
  | "bottom";

// Lines rects up with each other, or with the canvas when there is only one.
export function align(rects: Rect[], to: Alignment, canvas: Canvas): Rect[] {
  const bounds =
    rects.length === 1
      ? { x: 0, y: 0, w: canvas.w, h: canvas.h }
      : (() => {
          const [x0, x1] = spanOf(rects, "x") as [number, number];
          const [y0, y1] = spanOf(rects, "y") as [number, number];
          return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
        })();
  return rects.map((rect) => {
    switch (to) {
      case "left":
        return { ...rect, x: bounds.x };
      case "center":
        return { ...rect, x: bounds.x + (bounds.w - rect.w) / 2 };
      case "right":
        return { ...rect, x: bounds.x + bounds.w - rect.w };
      case "top":
        return { ...rect, y: bounds.y };
      case "middle":
        return { ...rect, y: bounds.y + (bounds.h - rect.h) / 2 };
      default:
        return { ...rect, y: bounds.y + bounds.h - rect.h };
    }
  });
}
