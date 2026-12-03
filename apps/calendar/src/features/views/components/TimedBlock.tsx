import type { CSSProperties, ReactNode } from "react";
import { cn } from "@soroi/ui";

// A timed item in the day columns. top and bottom are minutes after midnight.
export function TimedBlock({
  top,
  bottom,
  column,
  columns,
  hue,
  children,
  onOpen,
}: {
  top: number;
  bottom: number;
  column: number;
  columns: number;
  hue: CSSProperties;
  children: ReactNode;
  onOpen?: () => void;
}) {
  const style: CSSProperties = {
    ...hue,
    top: `calc(var(--hour) * ${top / 60})`,
    height: `max(calc(var(--hour) * ${(bottom - top) / 60} - 2px), 1.25rem)`,
    left: `calc(${(column / columns) * 100}% + 2px)`,
    width: `calc(${100 / columns}% - 4px)`,
  };
  // Items under 45 minutes get one line, so the title and the time do not overlap.
  const className = cn(
    "cal-event rounded-chip text-2xs absolute flex cursor-pointer overflow-hidden px-1.5 py-0.5 text-left leading-tight hover:z-10 hover:brightness-95",
    bottom - top < 45 ? "flex-row items-baseline gap-1" : "flex-col",
  );
  return (
    <button
      type="button"
      style={style}
      className={className}
      onClick={(event) => {
        event.stopPropagation();
        onOpen?.();
      }}
    >
      {children}
    </button>
  );
}
