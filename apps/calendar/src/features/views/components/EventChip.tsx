import type { CSSProperties } from "react";
import { cn } from "@soroi/ui";
import { Cake } from "lucide-react";

// One event in the whole-day row or in a month cell. time is set for timed events in the month view.
export function EventChip({
  title,
  time,
  birthday = false,
  hue,
  className,
  style,
  onOpen,
}: {
  title: string;
  time?: string;
  birthday?: boolean;
  hue: CSSProperties;
  className?: string;
  style?: CSSProperties;
  onOpen: () => void;
}) {
  return (
    <button
      type="button"
      onClick={(event) => {
        event.stopPropagation();
        onOpen();
      }}
      style={{ ...hue, ...style }}
      className={cn(
        "cal-event rounded-chip text-2xs flex w-full min-w-0 cursor-pointer items-center gap-1 px-1.5 py-0.5 text-left font-medium hover:brightness-95",
        className,
      )}
    >
      {birthday ? <Cake className="size-3 shrink-0" /> : null}
      {time ? (
        <span className="shrink-0 tabular-nums opacity-75">{time}</span>
      ) : null}
      <span className="truncate">{title || "Untitled"}</span>
    </button>
  );
}
