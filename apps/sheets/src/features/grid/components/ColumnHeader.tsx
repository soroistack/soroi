import type { MouseEvent } from "react";
import { cn } from "@soroi/ui";
import { colName } from "~/features/formulas/address";

export function ColumnHeader({
  col,
  width,
  picked,
  onResizeStart,
}: {
  col: number;
  width: number;
  picked: boolean;
  onResizeStart: (col: number, event: MouseEvent) => void;
}) {
  return (
    <div
      data-col-head={col}
      style={{ width }}
      className={cn(
        "border-line bg-cell-head text-fg-subtle relative flex h-7 shrink-0 cursor-default items-center justify-center border-r border-b text-xs",
        picked && "text-fg bg-raised font-medium",
      )}
    >
      {colName(col)}
      <span
        aria-hidden
        onMouseDown={(event) => {
          event.stopPropagation();
          onResizeStart(col, event);
        }}
        className="hover:bg-accent/60 absolute top-0 -right-1 z-10 h-full w-2 cursor-col-resize"
      />
    </div>
  );
}
