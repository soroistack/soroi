import type { CSSProperties } from "react";
import type { Holiday } from "~/features/holidays/holiday";
import type { NotesTask } from "~/features/tasks/plan";
import type { DayKey } from "~/features/views/days";
import type { ShownEvent } from "~/features/views/layout";
import { cn } from "@soroi/ui";
import { hueStyle } from "~/features/calendars/calendar-colors";
import { HolidayChip } from "~/features/holidays/components/HolidayChip";
import { colorOf, ZONE } from "~/features/landing/demo-week";
import { DayLanes } from "~/features/views/components/DayLanes";
import { EventChip } from "~/features/views/components/EventChip";
import { TaskChip } from "~/features/views/components/TaskChip";
import { TimedBlock } from "~/features/views/components/TimedBlock";
import { dayLabel, hourLabel, timeLabel } from "~/features/views/format";
import {
  coversDay,
  laneCount,
  placeColumns,
  placeLanes,
  timedSegments,
} from "~/features/views/layout";

type WholeDayItem =
  | { kind: "holiday"; holiday: Holiday }
  | { kind: "event"; event: ShownEvent }
  | { kind: "task"; task: NotesTask };

const nothing = () => undefined;

// A part of the real week view, cut to some hours. It cannot be clicked.
export function DemoWeek({
  days,
  hours,
  events,
  tasks = [],
  holidays = [],
  anyTime = true,
  // The calendar whose events pop in when they arrive.
  fresh,
  spot = null,
  // Days left out at the start of the week on a phone.
  phoneSkips = 0,
}: {
  days: DayKey[];
  hours: [from: number, to: number];
  events: ShownEvent[];
  tasks?: NotesTask[];
  holidays?: Holiday[];
  // The row above the hours. It stays when it is empty, so a tick moves nothing.
  anyTime?: boolean;
  fresh?: string;
  spot?: { day: DayKey; minutes: number } | null;
  phoneSkips?: number;
}) {
  const [from, to] = hours;
  const wholeDay = placeLanes<WholeDayItem>(
    [
      ...holidays.map((holiday) => ({ kind: "holiday" as const, holiday })),
      ...events
        .filter((event) => event.allDay)
        .map((event) => ({ kind: "event" as const, event })),
      ...tasks.map((task) => ({ kind: "task" as const, task })),
    ],
    days,
    (item, day) =>
      item.kind === "holiday"
        ? item.holiday.date === day
        : item.kind === "event"
          ? coversDay(item.event, day)
          : item.task.when.date === day,
    (item) => item.kind === "task",
  );
  const skipped = (index: number) => index < phoneSkips && "max-sm:hidden";
  return (
    <div
      inert
      className="demo-week"
      style={
        {
          "--days": days.length,
          "--phone-days": days.length - phoneSkips,
        } as CSSProperties
      }
    >
      <div className="demo-days">
        <span />
        {days.map((day, index) => (
          <div
            key={day}
            className={cn(
              "flex items-baseline justify-center gap-1.5 py-2 text-sm",
              skipped(index),
            )}
          >
            <span className="text-fg-subtle">{dayLabel(day, "EEE")}</span>
            <span className="font-medium tabular-nums">
              {dayLabel(day, "d")}
            </span>
          </div>
        ))}
      </div>
      {anyTime ? (
        <div className="demo-days">
          <span className="text-fg-subtle text-2xs self-center pr-2 text-right max-sm:leading-tight">
            Any time
          </span>
          {days.map((day, index) => (
            <div
              key={day}
              className={cn(
                "border-line demo-any flex min-w-0 flex-col gap-0.5 border-l p-1",
                skipped(index),
              )}
            >
              <DayLanes
                lanes={wholeDay}
                index={index}
                count={laneCount(wholeDay, index)}
                renderBar={({ item }, shape) =>
                  item.kind === "holiday" ? (
                    <HolidayChip
                      key={item.holiday.name}
                      holiday={item.holiday}
                    />
                  ) : item.kind === "event" ? (
                    <EventChip
                      key={item.event.id}
                      title={item.event.title}
                      birthday={item.event.kind === "birthday"}
                      hue={hueStyle(colorOf(item.event.calendarId))}
                      onOpen={nothing}
                      {...shape}
                    />
                  ) : (
                    <TaskChip
                      key={item.task.pageId}
                      task={item.task}
                      onOpen={nothing}
                      {...shape}
                    />
                  )
                }
              />
            </div>
          ))}
        </div>
      ) : null}
      <div
        className="overflow-hidden"
        style={{ height: `calc(var(--hour) * ${to - from})` }}
      >
        <div
          className="demo-days"
          style={{
            height: `calc(var(--hour) * ${to})`,
            marginTop: `calc(var(--hour) * ${-from})`,
          }}
        >
          <div className="relative">
            {Array.from({ length: to - from - 1 }, (_, i) => from + 1 + i).map(
              (hour) => (
                <span
                  key={hour}
                  className="text-fg-subtle text-2xs absolute right-2 -translate-y-1/2 tabular-nums"
                  style={{ top: `calc(var(--hour) * ${hour})` }}
                >
                  {hourLabel(hour, false)}
                </span>
              ),
            )}
          </div>
          {days.map((day, index) => (
            <div
              key={day}
              className={cn(
                "border-line demo-hours relative border-l",
                skipped(index),
              )}
            >
              {spot?.day === day ? (
                <div
                  className="bg-accent/20 absolute inset-x-0 rounded-sm"
                  style={{
                    top: `calc(var(--hour) * ${spot.minutes / 60})`,
                    height: "calc(var(--hour) / 2)",
                  }}
                />
              ) : null}
              {placeColumns(timedSegments(events, day, ZONE)).map((row) => (
                <div
                  key={row.item.id}
                  className={cn(
                    "contents",
                    row.item.calendarId === fresh && "demo-fresh",
                  )}
                >
                  <TimedBlock
                    top={row.top}
                    bottom={row.bottom}
                    column={row.column}
                    columns={row.columns}
                    hue={hueStyle(colorOf(row.item.calendarId))}
                  >
                    <span className="shrink-0 truncate font-medium">
                      {row.item.title}
                    </span>
                    <span className="truncate tabular-nums opacity-75">
                      {timeLabel(row.item.start, ZONE, false)}
                    </span>
                  </TimedBlock>
                </div>
              ))}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
