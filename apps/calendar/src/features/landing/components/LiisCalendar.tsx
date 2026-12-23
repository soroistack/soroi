import { hueStyle } from "~/features/calendars/calendar-colors";
import { CalendarRow } from "~/features/calendars/components/CalendarRow";
import { DemoWeek } from "~/features/landing/components/DemoWeek";
import {
  liis,
  liisEvents,
  week,
  weekend,
  weekendEvents,
} from "~/features/landing/demo-week";

const nothing = () => undefined;

// The weekend as Liis sees it. A shared calendar shows after she adds it to her list.
export function LiisCalendar({
  listed,
  arrived,
}: {
  listed: boolean;
  arrived: number;
}) {
  return (
    <div className="rounded-panel bg-surface shadow-menu p-4 sm:p-5">
      <p className="font-display px-1 text-xl font-medium tracking-tight">
        Liis has it too
      </p>
      <ul
        inert
        className="grid min-h-16 grid-cols-[2fr_3fr] items-center gap-2 py-1"
      >
        <CalendarRow
          name={liis.name}
          detail="Only you"
          hue={hueStyle(liis.color)}
          active
          onToggle={nothing}
        />
        {listed ? (
          <CalendarRow
            name={weekend.name}
            detail="Mari Tamm"
            hue={hueStyle(weekend.color)}
            active
            onToggle={nothing}
          />
        ) : (
          <li className="text-fg-subtle text-caption pl-2">
            1 more calendar to add
          </li>
        )}
      </ul>
      <DemoWeek
        days={week.slice(4)}
        hours={[14, 22]}
        anyTime={false}
        events={[...liisEvents, ...weekendEvents.slice(0, arrived)]}
        fresh={weekend.id}
      />
    </div>
  );
}
