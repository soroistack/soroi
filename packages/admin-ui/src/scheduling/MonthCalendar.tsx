import { ChevronLeft, ChevronRight } from "lucide-react";
import { IconButton } from "../buttons/IconButton";
import { cn } from "../theme/class-names";
import { addMonths, monthGrid, parseDay } from "./calendar-days";

export interface CalendarDayInfo {
  // Number shown under the date, e.g. bookings that day.
  count?: number;
  // "busy" tints the day, "full" marks it fully booked, "closed" greys it out.
  tone?: "busy" | "full" | "closed";
}

interface MonthCalendarProps {
  // "YYYY-MM"
  month: string;
  onMonthChange: (month: string) => void;
  // "YYYY-MM-DD"
  selected?: string;
  onSelect?: (day: string) => void;
  today?: string;
  days?: Readonly<Record<string, CalendarDayInfo>>;
  // BCP 47 tag for month and weekday names, e.g. "et-EE".
  locale?: string;
  className?: string;
}

export function MonthCalendar({
  month,
  onMonthChange,
  selected,
  onSelect,
  today,
  days = {},
  locale = "en-GB",
  className,
}: MonthCalendarProps) {
  const title = new Intl.DateTimeFormat(locale, {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(parseDay(`${month}-01`));
  const weekday = new Intl.DateTimeFormat(locale, { weekday: "short", timeZone: "UTC" });
  const grid = monthGrid(month);

  return (
    <div className={cn("flex flex-col gap-3", className)}>
      <div className="flex items-center justify-between gap-2">
        <IconButton icon={ChevronLeft} label="Previous month" onClick={() => onMonthChange(addMonths(month, -1))} />
        <span className="font-semibold first-letter:uppercase">{title}</span>
        <IconButton icon={ChevronRight} label="Next month" onClick={() => onMonthChange(addMonths(month, 1))} />
      </div>
      <div className="grid grid-cols-7 gap-1 text-center">
        {grid.slice(0, 7).map((day) => (
          <span key={day} className="text-fg-subtle pb-1 text-xs first-letter:uppercase">
            {weekday.format(parseDay(day))}
          </span>
        ))}
        {grid.map((day) => {
          const info = days[day];
          const inMonth = day.startsWith(month);
          const isSelected = day === selected;
          return (
            <button
              key={day}
              type="button"
              disabled={!onSelect}
              aria-pressed={isSelected}
              aria-label={`${day}${info?.count ? `, ${info.count}` : ""}`}
              onClick={() => onSelect?.(day)}
              className={cn(
                "rounded-control flex h-11 flex-col sm:h-12 items-center justify-center gap-0.5 text-sm tabular-nums transition-colors enabled:cursor-pointer",
                !inMonth && "text-fg-subtle/60",
                info?.tone === "busy" && "bg-accent-soft/50",
                info?.tone === "full" && "bg-accent-soft",
                info?.tone === "closed" && "bg-muted text-fg-subtle",
                day === today && "ring-accent ring-1 ring-inset",
                isSelected
                  ? "bg-accent text-accent-fg"
                  : "enabled:hover:bg-muted",
              )}
            >
              {Number(day.slice(8))}
              {info?.count ? (
                <span className={cn("text-2xs leading-none", isSelected ? "text-accent-fg/80" : "text-fg-muted")}>
                  {info.count}
                </span>
              ) : null}
            </button>
          );
        })}
      </div>
    </div>
  );
}
