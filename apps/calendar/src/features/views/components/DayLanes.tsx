import type { CSSProperties, ReactNode } from "react";
import type { Laned } from "~/features/views/layout";
import { cn } from "@soroi/ui";

export type BarShape = { className: string; style: CSSProperties };

// One day of a row of days. Bars start on their first day and reach over the next days' cells.
// The other lanes get empty room, so every bar keeps its lane.
export function DayLanes<T>({
  lanes,
  index,
  count,
  renderBar,
}: {
  lanes: Laned<T>[];
  index: number;
  count: number;
  renderBar: (bar: Laned<T>, shape: BarShape) => ReactNode;
}) {
  return Array.from({ length: count }, (_, lane) => {
    const bar = lanes.find((row) => row.lane === lane && row.first === index);
    if (!bar)
      return <span key={`lane-${lane}`} aria-hidden className="h-5 shrink-0" />;
    const days = bar.last - bar.first + 1;
    return renderBar(bar, {
      className: cn(
        "relative z-10 shrink-0",
        bar.goesOnBefore && "rounded-l-none",
        bar.goesOnAfter && "rounded-r-none",
      ),
      // A cell has 0.25rem padding on both sides and a 1px border between days.
      style: { width: `calc(${days} * 100% + ${days - 1} * (0.5rem + 1px))` },
    });
  });
}
