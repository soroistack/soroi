import type { EventKind } from "~/features/events/kind";
import type { NotesTask } from "~/features/tasks/plan";
import type { DayKey } from "~/features/views/days";
import { TZDate } from "@date-fns/tz";
import { addDays, keyIn, keyOfUtc } from "~/features/views/days";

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
export function isDayTask(task: NotesTask, day: DayKey) {
  const { date, time, endDate } = task.when;
  if (day < date || day > (endDate ?? date)) return false;
  return !time || day !== date;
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

export type Laned<T> = {
  item: T;
  // Indexes of the first and last shown day the item covers.
  first: number;
  last: number;
  lane: number;
  // The item goes on before the first or after the last shown day.
  goesOnBefore: boolean;
  goesOnAfter: boolean;
};

/**
 * Stacks the items of a row of days into lanes. An item keeps one lane on all its days, so a
 * multi-day item draws as one bar and later items fill the gaps above. Pinned items take the
 * top lanes before all others.
 */
export function placeLanes<T>(
  items: T[],
  days: DayKey[],
  shows: (item: T, day: DayKey) => boolean,
  pinned: (item: T) => boolean = () => false,
): Laned<T>[] {
  const runs = items.flatMap((item) => {
    const hits = days.flatMap((day, index) =>
      shows(item, day) ? [index] : [],
    );
    if (hits.length === 0) return [];
    return [{ item, first: hits[0]!, last: hits[hits.length - 1]! }];
  });
  runs.sort(
    (a, b) =>
      Number(pinned(b.item)) - Number(pinned(a.item)) ||
      a.first - b.first ||
      b.last - b.first - (a.last - a.first),
  );
  const taken: boolean[][] = [];
  return runs.map((run) => {
    let lane = 0;
    while (taken[lane]?.slice(run.first, run.last + 1).some(Boolean)) lane++;
    taken[lane] ??= [];
    for (let index = run.first; index <= run.last; index++)
      taken[lane]![index] = true;
    return {
      ...run,
      lane,
      goesOnBefore: run.first === 0 && shows(run.item, addDays(days[0]!, -1)),
      goesOnAfter:
        run.last === days.length - 1 &&
        shows(run.item, addDays(days[days.length - 1]!, 1)),
    };
  });
}

// The lanes a day needs: up to its lowest bar.
export function laneCount<T>(lanes: Laned<T>[], index: number) {
  return Math.max(
    0,
    ...lanes
      .filter((row) => row.first <= index && index <= row.last)
      .map((row) => row.lane + 1),
  );
}
