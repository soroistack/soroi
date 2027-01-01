import type { EventForm } from "~/features/events/event-form";
import { useState } from "react";
import { cn } from "@soroi/ui";
import { hueStyle } from "~/features/calendars/calendar-colors";
import { RepeatFields } from "~/features/events/components/RepeatFields";
import { fieldsOfForm } from "~/features/events/event-form";
import { occurrenceStarts } from "~/features/events/repeat";
import { home, ZONE } from "~/features/landing/demo-week";
import { dayList, dayStart, keyIn } from "~/features/views/days";
import { dayLabel } from "~/features/views/format";

const FIRST = "2027-02-01";
const END = "2027-03-01";
const month = dayList(FIRST, END);

const start: EventForm = {
  calendarId: home.id,
  title: "Choir practice",
  allDay: false,
  startDate: "2027-02-02",
  startTime: "18:30",
  endDate: "2027-02-02",
  endTime: "20:00",
  repeat: "weekly",
  repeatEvery: 1,
  repeatWeekdays: [2, 4],
  repeatEnds: "never",
  repeatUntil: "",
  repeatCount: 5,
  location: "",
  notes: "",
};

export function RepeatDemo() {
  const [form, setForm] = useState(start);
  const days = new Set(
    occurrenceStarts(
      fieldsOfForm(form, ZONE),
      dayStart(FIRST, ZONE),
      dayStart(END, ZONE),
      ZONE,
    ).map((date) => keyIn(date, ZONE)),
  );
  return (
    <div className="bg-surface rounded-panel demo-repeat p-5 sm:p-7">
      <div className="demo-repeat-parts grid gap-8">
        <RepeatFields
          form={form}
          set={(changes) => setForm((current) => ({ ...current, ...changes }))}
        />
        <div className="flex flex-col gap-3">
          <p className="flex items-baseline justify-between gap-3 text-sm font-medium">
            {form.title}
            <span className="text-fg-subtle font-normal">February</span>
          </p>
          <ol className="grid grid-cols-7 gap-1" style={hueStyle(home.color)}>
            {month.slice(0, 7).map((day) => (
              <li
                key={day}
                aria-hidden
                className="text-fg-subtle text-2xs text-center"
              >
                {dayLabel(day, "EEEEE")}
              </li>
            ))}
            {month.map((day) => (
              <li
                key={day}
                className={cn(
                  "rounded-chip demo-cell grid place-items-center text-sm tabular-nums",
                  days.has(day) ? "cal-event font-semibold" : "text-fg-muted",
                )}
              >
                {dayLabel(day, "d")}
              </li>
            ))}
          </ol>
        </div>
      </div>
    </div>
  );
}
