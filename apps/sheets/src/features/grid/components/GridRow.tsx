import type { Shown } from "~/features/grid/geometry";
import { memo } from "react";
import { cn } from "@soroi/ui";
import { FILL_CLASSES } from "~/features/grid/fill-classes";
import { HEAD_W, ROW_H } from "~/features/grid/geometry";

// Redraws only when its own cells, the column widths or its header highlight change.
export const GridRow = memo(function GridRow({
  row,
  edges,
  line,
  picked,
}: {
  row: number;
  edges: number[];
  line: Map<number, Shown> | undefined;
  picked: boolean;
}) {
  const count = edges.length - 1;
  return (
    <div
      className="absolute left-0 flex h-7"
      style={{ top: ROW_H * (row + 1), width: HEAD_W + edges[count]! }}
    >
      <div
        data-row-head={row}
        className={cn(
          "border-line bg-cell-head text-fg-subtle sticky left-0 z-20 flex w-12 shrink-0 cursor-default items-center justify-center border-r border-b text-xs tabular-nums",
          picked && "text-fg bg-raised font-medium",
        )}
      >
        {row + 1}
      </div>
      {Array.from({ length: count }, (_, col) => {
        const cell = line?.get(col);
        return (
          <div
            key={col}
            data-r={row}
            data-c={col}
            style={{ width: edges[col + 1]! - edges[col]! }}
            className={cn(
              "border-grid-line flex h-7 shrink-0 items-center overflow-hidden border-r border-b px-1.5 text-sm whitespace-pre",
              cell?.align === "right" && "justify-end tabular-nums",
              cell?.align === "center" && "justify-center",
              cell?.bold && "font-semibold",
              cell?.italic && "italic",
              cell?.fill && FILL_CLASSES[cell.fill],
              cell?.error && "text-danger",
            )}
          >
            <span className="truncate">{cell?.text}</span>
          </div>
        );
      })}
    </div>
  );
});
