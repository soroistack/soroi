import type { CSSProperties } from "react";
import type { Holiday } from "~/features/holidays/holiday";
import type { NotesTask } from "~/features/tasks/plan";
import type { DayKey, PointedSlot } from "~/features/views/days";
import type { Laned, ShownEvent } from "~/features/views/layout";
import { cn } from "@soroi/ui";
import { HolidayChip } from "~/features/holidays/components/HolidayChip";
import { useHour12 } from "~/features/session/use-hour12";
import { DayLanes } from "~/features/views/components/DayLanes";
import { EventChip } from "~/features/views/components/EventChip";
import { TaskChip } from "~/features/views/components/TaskChip";
import { keyIn } from "~/features/views/days";
import { dayLabel, timeLabel } from "~/features/views/format";
import { coversDay, laneCount, placeLanes } from "~/features/views/layout";

type MonthItem =
  | { kind: "holiday"; holiday: Holiday }
  | { kind: "event"; event: ShownEvent }
  | { kind: "task"; task: NotesTask };

const SHOWN = 3;

export function MonthGrid({
  days,
  month,
  today,
  timeZone,
  events,
  tasks,
  holidays,
  hueOf,
  onOpen,
  onOpenTask,
  onNew,
  onShowDay,
  onPoint,
}: {
  days: DayKey[];
  // "YYYY-MM" of the month in view. Days of other months are dimmed.
  month: string;
  today: DayKey;
  timeZone: string;
  events: ShownEvent[];
  tasks: NotesTask[];
  holidays: Holiday[];
  hueOf: (calendarId: string) => CSSProperties;
  onOpen: (event: ShownEvent) => void;
  onOpenTask: (task: NotesTask) => void;
  onNew: (day: DayKey, minutes: number | null) => void;
  onShowDay: (day: DayKey) => void;
  onPoint: (slot: PointedSlot | null) => void;
}) {
  const hour12 = useHour12();
  const items: MonthItem[] = [
    ...holidays.map((holiday) => ({ kind: "holiday" as const, holiday })),
    ...events.map((event) => ({ kind: "event" as const, event })),
    ...tasks.map((task) => ({ kind: "task" as const, task })),
  ];
  const weeks = Array.from({ length: days.length / 7 }, (_, week) => {
    const lanes = placeLanes(
      items,
      days.slice(week * 7, week * 7 + 7),
      (item, day) =>
        item.kind === "holiday"
          ? item.holiday.date === day
          : item.kind === "event"
            ? item.event.allDay
              ? coversDay(item.event, day)
              : keyIn(item.event.start, timeZone) === day
            : item.task.when.date <= day &&
              day <= (item.task.when.endDate ?? item.task.when.date),
      (item) => item.kind === "task",
    );
    // A full day gives its last lane to the "more" button. A bar shows only where every day has room for it.
    const limits = Array.from({ length: 7 }, (_, index) =>
      laneCount(lanes, index) > SHOWN ? SHOWN - 1 : SHOWN,
    );
    const fits = (row: Laned<MonthItem>) =>
      limits.slice(row.first, row.last + 1).every((limit) => row.lane < limit);
    return {
      lanes,
      limits,
      drawn: lanes.filter(fits),
      hidden: lanes.filter((row) => !fits(row)),
    };
  });
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="border-line grid grid-cols-7 border-b">
        {days.slice(0, 7).map((day) => (
          <span key={day} className="text-fg-subtle py-2 text-center text-sm">
            {dayLabel(day, "EEE")}
          </span>
        ))}
      </div>
      <div
        className="grid min-h-0 flex-1 grid-cols-7 overflow-y-auto"
        style={{ gridAutoRows: "minmax(7rem, 1fr)" }}
      >
        {days.map((day, dayIndex) => {
          const week = weeks[Math.floor(dayIndex / 7)]!;
          const index = dayIndex % 7;
          const shown = Math.min(
            laneCount(week.lanes, index),
            week.limits[index]!,
          );
          const hidden = week.hidden.filter(
            (row) => row.first <= index && index <= row.last,
          ).length;
          return (
            <div
              key={day}
              onClick={() => onNew(day, null)}
              onMouseEnter={() => onPoint({ dayIndex, minutes: null })}
              onMouseLeave={() => onPoint(null)}
              className={cn(
                "border-line hover:bg-accent/8 flex min-w-0 cursor-pointer flex-col gap-0.5 border-r border-b p-1 transition-colors duration-150",
                day.slice(0, 7) !== month && "bg-raised/40",
              )}
            >
              <button
                type="button"
                onClick={(event) => {
                  event.stopPropagation();
                  onShowDay(day);
                }}
                className={cn(
                  "text-caption hover:bg-raised grid size-6 cursor-pointer place-items-center self-start rounded-full tabular-nums",
                  day === today &&
                    "bg-accent text-accent-ink hover:bg-accent font-semibold",
                  day.slice(0, 7) !== month &&
                    day !== today &&
                    "text-fg-subtle",
                )}
              >
                {dayLabel(day, "d")}
              </button>
              <DayLanes
                lanes={week.drawn}
                index={index}
                count={shown}
                renderBar={({ item }, shape) =>
                  item.kind === "holiday" ? (
                    <HolidayChip
                      key={`holiday-${item.holiday.name}`}
                      holiday={item.holiday}
                    />
                  ) : item.kind === "event" ? (
                    <EventChip
                      key={`${item.event.id}-${item.event.start.getTime()}`}
                      title={item.event.title}
                      birthday={item.event.kind === "birthday"}
                      time={
                        item.event.allDay
                          ? undefined
                          : timeLabel(item.event.start, timeZone, hour12)
                      }
                      hue={hueOf(item.event.calendarId)}
                      onOpen={() => onOpen(item.event)}
                      {...shape}
                    />
                  ) : (
                    <TaskChip
                      key={item.task.pageId}
                      task={item.task}
                      onOpen={onOpenTask}
                      showTime
                      {...shape}
                    />
                  )
                }
              />
              {hidden > 0 ? (
                <button
                  type="button"
                  onClick={(event) => {
                    event.stopPropagation();
                    onShowDay(day);
                  }}
                  className="text-fg-subtle hover:text-fg text-2xs cursor-pointer self-start px-1.5 font-medium"
                >
                  {hidden} more
                </button>
              ) : null}
            </div>
          );
        })}
      </div>
    </div>
  );
}
