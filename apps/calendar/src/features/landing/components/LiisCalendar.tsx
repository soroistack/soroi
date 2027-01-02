import type { AccessLevel } from "~/features/calendars/access";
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

export function LiisCalendar({ access }: { access: AccessLevel }) {
  const shared = access !== "none";
  return (
    <div className="rounded-panel bg-surface p-4 sm:p-5">
      <p className="font-display px-1 text-xl font-medium tracking-tight">
        What Liis sees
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
        {shared ? (
          <CalendarRow
            name={weekend.name}
            detail={
              access === "edit" ? "Mari Tamm · you can change it" : "Mari Tamm"
            }
            hue={hueStyle(weekend.color)}
            active
            onToggle={nothing}
          />
        ) : null}
      </ul>
      <DemoWeek
        days={week.slice(4)}
        hours={[14, 22]}
        anyTime={false}
        events={[...liisEvents, ...(shared ? weekendEvents : [])]}
        fresh={[weekend.id]}
      />
    </div>
  );
}
