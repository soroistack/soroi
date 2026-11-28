import type { Guide, WorldRect } from "~/features/editor/editor-store";

export type MeasureLine = Guide & { label: string };

function right(rect: WorldRect) {
  return rect.x + rect.width;
}

function bottom(rect: WorldRect) {
  return rect.y + rect.height;
}

function contains(outer: WorldRect, inner: WorldRect) {
  return (
    inner.x >= outer.x &&
    inner.y >= outer.y &&
    right(inner) <= right(outer) &&
    bottom(inner) <= bottom(outer)
  );
}

function label(value: number) {
  return String(Math.round(value));
}

// Redlines between the selected layer and the hovered one, like Figma's Alt-hover:
// inside distances when one holds the other, else the gaps between them.
export function measureLines(
  selected: WorldRect,
  hovered: WorldRect,
): MeasureLine[] {
  const lines: MeasureLine[] = [];
  const outer = contains(hovered, selected)
    ? hovered
    : contains(selected, hovered)
      ? selected
      : null;
  if (outer) {
    const inner = outer === hovered ? selected : hovered;
    const cy = inner.y + inner.height / 2;
    const cx = inner.x + inner.width / 2;
    const add = (
      x1: number,
      y1: number,
      x2: number,
      y2: number,
      value: number,
    ) => {
      if (value > 0.5) lines.push({ x1, y1, x2, y2, label: label(value) });
    };
    add(outer.x, cy, inner.x, cy, inner.x - outer.x);
    add(right(inner), cy, right(outer), cy, right(outer) - right(inner));
    add(cx, outer.y, cx, inner.y, inner.y - outer.y);
    add(cx, bottom(inner), cx, bottom(outer), bottom(outer) - bottom(inner));
    return lines;
  }
  const overlapTop = Math.max(selected.y, hovered.y);
  const overlapBottom = Math.min(bottom(selected), bottom(hovered));
  const y =
    overlapTop < overlapBottom
      ? (overlapTop + overlapBottom) / 2
      : selected.y + selected.height / 2;
  if (right(selected) <= hovered.x)
    lines.push({
      x1: right(selected),
      y1: y,
      x2: hovered.x,
      y2: y,
      label: label(hovered.x - right(selected)),
    });
  else if (right(hovered) <= selected.x)
    lines.push({
      x1: right(hovered),
      y1: y,
      x2: selected.x,
      y2: y,
      label: label(selected.x - right(hovered)),
    });
  const overlapLeft = Math.max(selected.x, hovered.x);
  const overlapRight = Math.min(right(selected), right(hovered));
  const x =
    overlapLeft < overlapRight
      ? (overlapLeft + overlapRight) / 2
      : selected.x + selected.width / 2;
  if (bottom(selected) <= hovered.y)
    lines.push({
      x1: x,
      y1: bottom(selected),
      x2: x,
      y2: hovered.y,
      label: label(hovered.y - bottom(selected)),
    });
  else if (bottom(hovered) <= selected.y)
    lines.push({
      x1: x,
      y1: bottom(hovered),
      x2: x,
      y2: selected.y,
      label: label(selected.y - bottom(hovered)),
    });
  return lines;
}

export type Snap = { dx: number; dy: number; guides: Guide[] };

// Snaps a moving box to the edges and centers of nearby boxes. `threshold` is in world units.
export function snapRect(
  moving: WorldRect,
  targets: WorldRect[],
  threshold: number,
): Snap {
  const xs = (rect: WorldRect) => [
    rect.x,
    rect.x + rect.width / 2,
    right(rect),
  ];
  const ys = (rect: WorldRect) => [
    rect.y,
    rect.y + rect.height / 2,
    bottom(rect),
  ];
  let bestX: { delta: number; at: number } | null = null;
  let bestY: { delta: number; at: number } | null = null;
  for (const target of targets) {
    for (const from of xs(moving))
      for (const to of xs(target)) {
        const delta = to - from;
        if (
          Math.abs(delta) <= threshold &&
          (!bestX || Math.abs(delta) < Math.abs(bestX.delta))
        )
          bestX = { delta, at: to };
      }
    for (const from of ys(moving))
      for (const to of ys(target)) {
        const delta = to - from;
        if (
          Math.abs(delta) <= threshold &&
          (!bestY || Math.abs(delta) < Math.abs(bestY.delta))
        )
          bestY = { delta, at: to };
      }
  }
  const dx = bestX?.delta ?? 0;
  const dy = bestY?.delta ?? 0;
  const snapped = { ...moving, x: moving.x + dx, y: moving.y + dy };
  const guides: Guide[] = [];
  // A guide spans the moving box and every target that lines up with it.
  if (bestX) {
    const aligned = targets.filter((target) =>
      xs(target).some((value) => Math.abs(value - bestX!.at) < 0.5),
    );
    const top = Math.min(snapped.y, ...aligned.map((target) => target.y));
    const end = Math.max(bottom(snapped), ...aligned.map(bottom));
    guides.push({ x1: bestX.at, y1: top, x2: bestX.at, y2: end });
  }
  if (bestY) {
    const aligned = targets.filter((target) =>
      ys(target).some((value) => Math.abs(value - bestY!.at) < 0.5),
    );
    const left = Math.min(snapped.x, ...aligned.map((target) => target.x));
    const end = Math.max(right(snapped), ...aligned.map(right));
    guides.push({ x1: left, y1: bestY.at, x2: end, y2: bestY.at });
  }
  return { dx, dy, guides };
}

export function intersects(a: WorldRect, b: WorldRect) {
  return a.x < right(b) && right(a) > b.x && a.y < bottom(b) && bottom(a) > b.y;
}
