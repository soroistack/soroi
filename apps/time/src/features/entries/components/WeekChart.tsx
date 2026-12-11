import { cn } from "@soroi/ui";
import { formatHours } from "~/features/clock/duration";

const DAY_NAMES = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const FULL_DAY_MS = 8 * 3600_000;

// Hours per day as bars. An 8 hour day fills the bar unless a longer day sets the scale.
export function WeekChart({
  days,
  totals,
  today,
}: {
  days: string[];
  totals: number[];
  today: string;
}) {
  const scale = Math.max(FULL_DAY_MS, ...totals);
  return (
    <div className="grid grid-cols-7 gap-2">
      {days.map((day, index) => {
        const ms = totals[index] ?? 0;
        return (
          <div key={day} className="flex flex-col items-center gap-1.5">
            <div className="bg-raised/60 rounded-chip relative flex h-20 w-full items-end overflow-hidden">
              <div
                suppressHydrationWarning
                className={cn(
                  "w-full transition-[height] duration-300",
                  day === today ? "bg-accent" : "bg-accent/45",
                )}
                style={{ height: `${(ms / scale) * 100}%` }}
              />
            </div>
            <span
              className={cn(
                "text-caption",
                day === today ? "text-fg font-medium" : "text-fg-subtle",
              )}
            >
              {DAY_NAMES[index]}
            </span>
            <span
              suppressHydrationWarning
              className="text-fg-muted font-mono text-xs tabular-nums"
            >
              {ms ? formatHours(ms) : "0:00"}
            </span>
          </div>
        );
      })}
    </div>
  );
}
