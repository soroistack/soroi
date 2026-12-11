import type { CSSProperties } from "react";
import type { Holiday } from "~/features/holidays/holiday";
import type { NotesTask } from "~/features/tasks/plan";
import type { DayKey } from "~/features/views/days";
import type { ShownEvent } from "~/features/views/layout";
import { useRef } from "react";
import { cn } from "@soroi/ui";
import { HolidayChip } from "~/features/holidays/components/HolidayChip";
import { useHour12 } from "~/features/session/use-hour12";
import { EventChip } from "~/features/views/components/EventChip";
import { TaskChip } from "~/features/views/components/TaskChip";
import { TimedBlock } from "~/features/views/components/TimedBlock";
import { keyIn } from "~/features/views/days";
import { clock, dayLabel, hourLabel, timeLabel } from "~/features/views/format";
import {
  coversDay,
  dayTasks,
  placeColumns,
  taskSegments,
  timedSegments,
} from "~/features/views/layout";

const HOURS = Array.from({ length: 24 }, (_, hour) => hour);

// The day and week views: a whole-day row on top and one column per day with the hours.
export function TimeGrid({
  days,
  today,
  now,
  timeZone,
  events,
  tasks,
  holidays,
  hueOf,
  onOpen,
  onOpenTask,
  onNew,
  onShowDay,
}: {
  days: DayKey[];
  today: DayKey;
  now: Date;
  timeZone: string;
  events: ShownEvent[];
  tasks: NotesTask[];
  holidays: Holiday[];
  hueOf: (calendarId: string) => CSSProperties;
  onOpen: (event: ShownEvent) => void;
  onOpenTask: (task: NotesTask) => void;
  onNew: (day: DayKey, minutes: number | null) => void;
  onShowDay: (day: DayKey) => void;
}) {
  const scrolled = useRef(false);
  const hour12 = useHour12();
  const columns = {
    gridTemplateColumns: `3.5rem repeat(${days.length}, minmax(0, 1fr))`,
  };
  const nowLocal = keyIn(now, timeZone) === today ? clock(now, timeZone) : null;
  const nowMinutes = nowLocal
    ? Number(nowLocal.slice(0, 2)) * 60 + Number(nowLocal.slice(3))
    : 0;

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div
        className="border-line grid [scrollbar-gutter:stable] overflow-y-hidden border-b"
        style={columns}
      >
        <span />
        {days.map((day) => (
          <button
            key={day}
            type="button"
            onClick={() => onShowDay(day)}
            className="hover:bg-raised/60 flex cursor-pointer items-baseline justify-center gap-1.5 py-2 text-sm"
          >
            <span className="text-fg-subtle">{dayLabel(day, "EEE")}</span>
            <span
              className={cn(
                "grid size-7 place-items-center rounded-full font-medium tabular-nums",
                day === today && "bg-accent text-accent-ink",
              )}
            >
              {dayLabel(day, "d")}
            </span>
          </button>
        ))}
      </div>
      <div
        className="border-line grid [scrollbar-gutter:stable] overflow-y-hidden border-b"
        style={columns}
      >
        <span className="text-fg-subtle text-2xs self-center pr-2 text-right">
          Any time
        </span>
        {days.map((day) => (
          <div
            key={day}
            onClick={() => onNew(day, null)}
            className="border-line flex min-h-8 cursor-pointer flex-col gap-0.5 border-l p-1"
          >
            {holidays
              .filter((holiday) => holiday.date === day)
              .map((holiday) => (
                <HolidayChip key={holiday.name} holiday={holiday} />
              ))}
            {events
              .filter((event) => event.allDay && coversDay(event, day))
              .map((event) => (
                <EventChip
                  key={`${event.id}-${event.start.getTime()}`}
                  title={event.title}
                  birthday={event.kind === "birthday"}
                  hue={hueOf(event.calendarId)}
                  onOpen={() => onOpen(event)}
                />
              ))}
            {dayTasks(tasks, day).map((task) => (
              <TaskChip key={task.pageId} task={task} onOpen={onOpenTask} />
            ))}
          </div>
        ))}
      </div>
      <div
        ref={(element) => {
          // Opens at 07:30, where most days start. Only on the first render, so paging keeps the scroll.
          if (element && !scrolled.current) {
            element.scrollTop = (element.scrollHeight / 24) * 7.5;
            scrolled.current = true;
          }
        }}
        className="min-h-0 flex-1 [scrollbar-gutter:stable] overflow-y-auto"
      >
        <div
          className="relative grid"
          style={{ ...columns, height: "calc(var(--hour) * 24)" }}
        >
          <div className="relative">
            {HOURS.slice(1).map((hour) => (
              <span
                key={hour}
                className="text-fg-subtle text-2xs absolute right-2 -translate-y-1/2 tabular-nums"
                style={{ top: `calc(var(--hour) * ${hour})` }}
              >
                {hourLabel(hour, hour12)}
              </span>
            ))}
          </div>
          {days.map((day) => {
            const placed = placeColumns<
              | { kind: "event"; event: ShownEvent }
              | { kind: "task"; task: NotesTask }
            >([
              ...timedSegments(events, day, timeZone).map((row) => ({
                ...row,
                item: { kind: "event" as const, event: row.item },
              })),
              ...taskSegments(tasks, day).map((row) => ({
                ...row,
                item: { kind: "task" as const, task: row.item },
              })),
            ]);
            return (
              <div
                key={day}
                onClick={(event) => {
                  const box = event.currentTarget.getBoundingClientRect();
                  const minutes =
                    ((event.clientY - box.top) / box.height) * 1440;
                  onNew(day, Math.floor(minutes / 30) * 30);
                }}
                className="border-line relative cursor-pointer border-l"
                style={{
                  backgroundImage:
                    "repeating-linear-gradient(to bottom, var(--grid-line) 0 1px, transparent 1px var(--hour))",
                }}
              >
                {placed.map((row) =>
                  row.item.kind === "event" ? (
                    <TimedBlock
                      key={`${row.item.event.id}-${row.item.event.start.getTime()}`}
                      top={row.top}
                      bottom={row.bottom}
                      column={row.column}
                      columns={row.columns}
                      hue={hueOf(row.item.event.calendarId)}
                      onOpen={() =>
                        row.item.kind === "event" && onOpen(row.item.event)
                      }
                    >
                      <span className="shrink-0 truncate font-medium">
                        {row.item.event.title}
                      </span>
                      <span className="truncate tabular-nums opacity-75">
                        {timeLabel(row.item.event.start, timeZone, hour12)}–
                        {timeLabel(row.item.event.end, timeZone, hour12)}
                        {row.item.event.location
                          ? ` · ${row.item.event.location}`
                          : ""}
                      </span>
                    </TimedBlock>
                  ) : (
                    <TaskChip
                      key={row.item.task.pageId}
                      task={row.item.task}
                      onOpen={onOpenTask}
                      showTime
                      className="absolute items-start"
                      style={{
                        top: `calc(var(--hour) * ${row.top / 60})`,
                        height: `max(calc(var(--hour) * ${(row.bottom - row.top) / 60} - 2px), 1.25rem)`,
                        left: `calc(${(row.column / row.columns) * 100}% + 2px)`,
                        width: `calc(${100 / row.columns}% - 4px)`,
                      }}
                    />
                  ),
                )}
                {day === today && nowLocal ? (
                  <div
                    aria-hidden
                    className="bg-danger pointer-events-none absolute right-0 left-0 z-20 h-0.5"
                    style={{ top: `calc(var(--hour) * ${nowMinutes / 60})` }}
                  >
                    <span className="bg-danger absolute -top-1 -left-1 size-2.5 rounded-full" />
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
