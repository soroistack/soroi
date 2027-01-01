import type { CSSProperties } from "react";
import { useState } from "react";
import { hueStyle, NOTES_HUE } from "~/features/calendars/calendar-colors";
import { CalendarRow } from "~/features/calendars/components/CalendarRow";
import { HOLIDAY_HUE } from "~/features/holidays/holiday";
import { DemoWeek } from "~/features/landing/components/DemoWeek";
import {
  birthday,
  holidays,
  home,
  homeEvents,
  jaan,
  jaanEvents,
  liis,
  liisEvents,
  notesTasks,
  week,
  weekend,
  weekendEvents,
  work,
  workEvents,
} from "~/features/landing/demo-week";

const rows: { id: string; name: string; detail: string; hue: CSSProperties }[] =
  [
    { ...work, detail: "Only you", hue: hueStyle(work.color) },
    { ...home, detail: "Shared with 1 person", hue: hueStyle(home.color) },
    {
      ...weekend,
      detail: "Shared with 2 people",
      hue: hueStyle(weekend.color),
    },
    { ...liis, detail: "Liis Tamm", hue: hueStyle(liis.color) },
    {
      ...jaan,
      detail: "Jaan Tamm · you can change it",
      hue: hueStyle(jaan.color),
    },
    {
      id: "notes",
      name: "Notes",
      detail: "Pages with a date in Soroi Notes",
      hue: NOTES_HUE,
    },
    { id: "holidays", name: "Holidays", detail: "Estonia", hue: HOLIDAY_HUE },
  ];

const events = [
  ...workEvents,
  ...homeEvents,
  ...weekendEvents,
  ...liisEvents,
  ...jaanEvents,
  birthday,
];

export function LayersDemo() {
  const [off, setOff] = useState<string[]>([]);
  return (
    <div className="bg-surface rounded-panel flex flex-col gap-3 p-3 sm:p-6">
      <ul className="grid grid-cols-2 gap-x-2 sm:grid-cols-3">
        {rows.map((row) => (
          <CalendarRow
            key={row.id}
            name={row.name}
            detail={row.detail}
            hue={row.hue}
            active={!off.includes(row.id)}
            onToggle={(active) =>
              setOff((ids) =>
                active ? ids.filter((id) => id !== row.id) : [...ids, row.id],
              )
            }
          />
        ))}
      </ul>
      <div className="demo-layers">
        <DemoWeek
          days={week.slice(2)}
          hours={[10, 21]}
          events={events.filter((event) => !off.includes(event.calendarId))}
          tasks={off.includes("notes") ? [] : notesTasks}
          holidays={off.includes("holidays") ? [] : holidays}
          phoneSkips={2}
        />
      </div>
    </div>
  );
}
