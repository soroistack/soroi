import type { DemoCalendar } from "~/features/landing/demo-week";
import { hueStyle } from "~/features/calendars/calendar-colors";
import { CalendarRow } from "~/features/calendars/components/CalendarRow";

const nothing = () => undefined;

export function HeroCalendars({
  title,
  rows,
  ticked,
}: {
  title: string;
  rows: (DemoCalendar & { detail: string })[];
  ticked: string[];
}) {
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <p className="text-fg-subtle text-2xs pl-2 font-semibold tracking-wide uppercase">
        {title}
      </p>
      <ul className="flex flex-col">
        {rows.map((row) => (
          <CalendarRow
            key={row.id}
            name={row.name}
            detail={row.detail}
            hue={hueStyle(row.color)}
            active={ticked.includes(row.id)}
            onToggle={nothing}
          />
        ))}
      </ul>
    </div>
  );
}
