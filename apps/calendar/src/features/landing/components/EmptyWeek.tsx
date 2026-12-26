import { cn } from "@soroi/ui";
import { dayList } from "~/features/views/days";
import { dayLabel, hourLabel } from "~/features/views/format";

const days = dayList("2027-03-01", "2027-03-08");
const HOURS = [9, 10, 11, 12, 13, 14];

// The week after the demo week. A click anywhere signs you in, where the app would add an event.
export function EmptyWeek({ signInHref }: { signInHref: string }) {
  return (
    <a href={signInHref} aria-label="Sign in" className="demo-empty group">
      <span />
      {days.map((day, index) => (
        <span
          key={day}
          className={cn(
            "flex items-baseline justify-center gap-1.5 pb-3",
            index > 2 && "max-sm:hidden",
          )}
        >
          <span className="text-fg-subtle">{dayLabel(day, "EEE")}</span>
          <span className="font-medium tabular-nums">{dayLabel(day, "d")}</span>
        </span>
      ))}
      {HOURS.map((hour) => (
        <span key={hour} className="contents">
          <span className="text-fg-subtle text-2xs -translate-y-2 pr-2 text-right tabular-nums">
            {hourLabel(hour, false)}
          </span>
          {days.map((day, index) => (
            <span
              key={day}
              className={cn(
                "demo-slot relative transition-colors duration-150",
                index > 2 && "max-sm:hidden",
              )}
            >
              {hour === 10 && index === 1 ? (
                <span className="demo-signin rounded-control bg-accent text-accent-ink flex flex-col items-start px-3 py-2.5 leading-tight font-semibold whitespace-nowrap transition-opacity duration-150 group-hover:opacity-85 lg:px-4 lg:py-3 lg:text-lg">
                  Sign in
                </span>
              ) : null}
            </span>
          ))}
        </span>
      ))}
    </a>
  );
}
