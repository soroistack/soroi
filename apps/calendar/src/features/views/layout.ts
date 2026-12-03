import type { EventKind } from "~/features/events/kind";
import type { NotesTask } from "~/features/tasks/plan";
import type { DayKey } from "~/features/views/days";
import { TZDate } from "@date-fns/tz";
import { keyIn, keyOfUtc } from "~/features/views/days";

// The parts of an occurrence the views need. Dates arrive as Date objects through superjson.
export type ShownEvent = {
  id: string;
  calendarId: string;
  kind: EventKind;
  title: string;
  // The first start of the series. A birthday's year is the birth year.
  seriesStart: Date;
  start: Date;
  end: Date;
  allDay: boolean;
  location: string;
};

export type Placed<T> = {
  item: T;
  // Minutes after midnight, wall clock.
  top: number;
  bottom: number;
  column: number;
  columns: number;
};

const minutesOf = (date: Date, timeZone: string) => {
  const local = new TZDate(date, timeZone);
  return local.getHours() * 60 + local.getMinutes();
};

// Whole-day events cover the days from their UTC start up to, not including, their UTC end.
export function coversDay(event: ShownEvent, day: DayKey) {
  return keyOfUtc(event.start) <= day && day < keyOfUtc(event.end);
}

// Timed events that touch the day, cut to the day, with times as wall-clock minutes.
export function timedSegments(
  events: ShownEvent[],
  day: DayKey,
  timeZone: string,
) {
  return events.flatMap((event) => {
    if (event.allDay) return [];
    const first = keyIn(event.start, timeZone);
    // An event that ends at 00:00 does not reach into the next day.
    const last = keyIn(new Date(event.end.getTime() - 1), timeZone);
    if (day < first || day > last) return [];
    const top = day === first ? minutesOf(event.start, timeZone) : 0;
    const bottom = day === last ? minutesOf(event.end, timeZone) || 1440 : 1440;
    return [{ item: event, top, bottom: Math.max(bottom, top + 1) }];
  });
}

// Notes pages with a time, as segments of the day. Without an end they take 30 minutes.
export function taskSegments(tasks: NotesTask[], day: DayKey) {
  return tasks.flatMap((task) => {
    const { when } = task;
    if (!when.time || when.date !== day) return [];
    const toMinutes = (clock: string) =>
      Number(clock.slice(0, 2)) * 60 + Number(clock.slice(3, 5));
    const top = toMinutes(when.time);
    const sameDayEnd = when.endTime && (when.endDate ?? when.date) === day;
    const bottom = sameDayEnd
      ? toMinutes(when.endTime!)
      : Math.min(top + 30, 1440);
    return [{ item: task, top, bottom: Math.max(bottom, top + 15) }];
  });
}

// Whole-day Notes pages, and timed ones on the days after their first.
export function dayTasks(tasks: NotesTask[], day: DayKey) {
  return tasks.filter((task) => {
    const { date, time, endDate } = task.when;
    if (day < date || day > (endDate ?? date)) return false;
    return !time || day !== date;
  });
}

/**
 * Side-by-side columns for overlapping items. Items that overlap form a group; each takes the first
 * free column, and every item in the group shares the group's column count.
 */
export function placeColumns<T>(
  segments: { item: T; top: number; bottom: number }[],
): Placed<T>[] {
  const sorted = [...segments].sort(
    (a, b) => a.top - b.top || b.bottom - a.bottom,
  );
  const placed: Placed<T>[] = [];
  let group: Placed<T>[] = [];
  let groupEnd = -1;
  const closeGroup = () => {
    const columns = Math.max(0, ...group.map((row) => row.column)) + 1;
    for (const row of group) row.columns = columns;
    group = [];
  };
  for (const segment of sorted) {
    if (segment.top >= groupEnd) {
      closeGroup();
      groupEnd = -1;
    }
    const taken = new Set(
      group.filter((row) => row.bottom > segment.top).map((row) => row.column),
    );
    let column = 0;
    while (taken.has(column)) column++;
    const row = { ...segment, column, columns: 1 };
    group.push(row);
    placed.push(row);
    groupEnd = Math.max(groupEnd, segment.bottom);
  }
  closeGroup();
  return placed;
}
