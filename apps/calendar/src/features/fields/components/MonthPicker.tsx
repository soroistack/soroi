import type { DayKey } from "~/features/views/days";
import { useState } from "react";
import { cn } from "@soroi/ui";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { addMonths, dayList, viewDays } from "~/features/views/days";
import { dayLabel } from "~/features/views/format";

const WEEKDAYS = ["M", "T", "W", "T", "F", "S", "S"];

// A small month to pick a day from. Days before `min` cannot be picked.
export function MonthPicker({
  value,
  today,
  min,
  onPick,
}: {
  value: DayKey | null;
  today: DayKey;
  min?: DayKey;
  onPick: (day: DayKey) => void;
}) {
  const [anchor, setAnchor] = useState(value ?? today);
  const { start, end } = viewDays("month", anchor);
  const month = anchor.slice(0, 7);
  return (
    <div className="flex w-64 flex-col gap-2">
      <div className="flex items-center justify-between">
        <button
          type="button"
          aria-label="Previous month"
          onClick={() => setAnchor(addMonths(anchor, -1))}
          className="rounded-chip text-fg-muted hover:bg-surface hover:text-fg grid size-7 cursor-pointer place-items-center"
        >
          <ChevronLeft className="size-4" />
        </button>
        <span className="text-sm font-medium">
          {dayLabel(anchor, "MMMM yyyy")}
        </span>
        <button
          type="button"
          aria-label="Next month"
          onClick={() => setAnchor(addMonths(anchor, 1))}
          className="rounded-chip text-fg-muted hover:bg-surface hover:text-fg grid size-7 cursor-pointer place-items-center"
        >
          <ChevronRight className="size-4" />
        </button>
      </div>
      <div className="text-2xs text-fg-subtle grid grid-cols-7 text-center">
        {WEEKDAYS.map((day, index) => (
          <span key={index}>{day}</span>
        ))}
      </div>
      <div className="grid grid-cols-7 gap-0.5">
        {dayList(start, end).map((day) => {
          const blocked = min !== undefined && day < min;
          return (
            <button
              key={day}
              type="button"
              disabled={blocked}
              onClick={() => onPick(day)}
              aria-label={dayLabel(day, "EEEE d MMMM yyyy")}
              aria-pressed={day === value}
              className={cn(
                "rounded-chip h-8 cursor-pointer text-sm tabular-nums disabled:cursor-not-allowed disabled:opacity-30",
                day.slice(0, 7) !== month && "text-fg-subtle",
                day === today && "text-accent font-semibold",
                day === value
                  ? "bg-accent text-accent-ink"
                  : "hover:bg-surface",
              )}
            >
              {dayLabel(day, "d")}
            </button>
          );
        })}
      </div>
      <button
        type="button"
        onClick={() => onPick(today)}
        disabled={min !== undefined && today < min}
        className="text-caption text-fg-muted hover:text-fg cursor-pointer self-start disabled:cursor-not-allowed disabled:opacity-40"
      >
        Today, {dayLabel(today, "d MMMM")}
      </button>
    </div>
  );
}
