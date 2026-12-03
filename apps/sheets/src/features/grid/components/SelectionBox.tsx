import type { Area } from "~/features/formulas/address";
import { HEAD_H, HEAD_W, ROW_H } from "~/features/grid/geometry";

export function SelectionBox({
  area,
  active,
  edges,
}: {
  area: Area;
  active: { row: number; col: number };
  edges: number[];
}) {
  const box = (top: number, left: number, bottom: number, right: number) => ({
    top: HEAD_H + top * ROW_H - 1,
    left: HEAD_W + edges[left]! - 1,
    width: edges[right + 1]! - edges[left]! + 1,
    height: (bottom - top + 1) * ROW_H + 1,
  });
  const many = area.top !== area.bottom || area.left !== area.right;
  return (
    <>
      {many ? (
        <div
          aria-hidden
          className="border-accent bg-cell-pick pointer-events-none absolute z-10 border"
          style={box(area.top, area.left, area.bottom, area.right)}
        />
      ) : null}
      <div
        aria-hidden
        className="border-accent pointer-events-none absolute z-10 border-2"
        style={box(active.row, active.col, active.row, active.col)}
      />
    </>
  );
}
