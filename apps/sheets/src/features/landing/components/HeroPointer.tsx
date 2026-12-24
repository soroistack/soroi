import type { Pos } from "~/features/grid/selection";
import { MousePointer2 } from "lucide-react";
import { HEAD_H, HEAD_W, ROW_H } from "~/features/grid/geometry";

export function HeroPointer({
  at,
  edges,
}: {
  at: Pos | null;
  edges: number[];
}) {
  // Left of the middle, so it does not cover the number.
  const x = at
    ? HEAD_W + edges[at.col]! + (edges[at.col + 1]! - edges[at.col]!) / 5
    : 420;
  const y = at ? HEAD_H + (at.row + 0.4) * ROW_H : 260;
  return (
    <MousePointer2
      data-on={at ? true : undefined}
      style={{ translate: `${x}px ${y}px` }}
      className="sheets-pointer"
    />
  );
}
