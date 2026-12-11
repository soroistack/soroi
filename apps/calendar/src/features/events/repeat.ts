import { TZDate } from "@date-fns/tz";
import { addDays, addMonths, addWeeks, addYears, getISODay } from "date-fns";
import { keyIn } from "~/features/views/days";

export const REPEATS = [
  "none",
  "daily",
  "weekly",
  "monthly",
  "yearly",
] as const;

export type Repeat = (typeof REPEATS)[number];

export const MAX_REPEAT_EVERY = 99;
export const MAX_REPEAT_COUNT = 999;

export type Repeating = {
  startsAt: Date;
  endsAt: Date;
  allDay: boolean;
  repeat: Repeat;
  repeatUntil: string | null;
  // Every n days, weeks, months or years. 1 when left out.
  repeatEvery?: number;
  // Weekly only: ISO weekdays, 1 is Monday. Empty means the weekday of the first start.
  repeatWeekdays?: number[];
  // The series ends after this many times. Null for no limit.
  repeatCount?: number | null;
};

// Safety stops for very old daily events and for long ranges.
const MAX_STEPS = 20_000;
const MAX_OCCURRENCES = 1_000;

const shift: Record<
  Exclude<Repeat, "none">,
  (date: Date, n: number) => Date
> = {
  daily: addDays,
  weekly: addWeeks,
  monthly: addMonths,
  yearly: addYears,
};

const periodDays: Partial<Record<Repeat, number>> = { daily: 1, weekly: 7 };

// The weekdays a weekly series falls on, sorted. Other repeats return the weekday of the first start.
export function weekdaysOf(event: Repeating, zone: string) {
  const own = getISODay(new TZDate(event.startsAt, zone));
  const days = event.repeat === "weekly" ? (event.repeatWeekdays ?? []) : [];
  return days.length ? [...new Set(days)].sort((a, b) => a - b) : [own];
}

/**
 * The start of every occurrence that overlaps [from, to). Timed events repeat on the same wall-clock
 * time in `timeZone`, so a 09:00 meeting stays at 09:00 after a DST change. Whole-day events
 * repeat in UTC, where they are stored. Each step counts from the first start, so a monthly event
 * on the 31st comes back on the 31st after a short month.
 */
export function occurrenceStarts(
  event: Repeating,
  from: Date,
  to: Date,
  timeZone: string,
): Date[] {
  const duration = event.endsAt.getTime() - event.startsAt.getTime();
  const overlaps = (start: Date) =>
    start < to && start.getTime() + duration > from.getTime();
  if (event.repeat === "none")
    return overlaps(event.startsAt) ? [event.startsAt] : [];

  const zone = event.allDay ? "UTC" : timeZone;
  const first = new TZDate(event.startsAt, zone);
  const every = Math.max(1, event.repeatEvery ?? 1);
  const count = event.repeatCount ?? null;
  const weekdays = weekdaysOf(event, zone);
  // Each period holds one time, or one per weekday for a weekly series. Weeks start on Monday.
  const base =
    event.repeat === "weekly"
      ? addDays(first, 1 - getISODay(first))
      : (first as Date);
  const timesIn = (period: number) =>
    event.repeat === "weekly"
      ? weekdays.map((day) =>
          addDays(shift.weekly(base, period * every), day - 1),
        )
      : [shift[event.repeat as Exclude<Repeat, "none">](base, period * every)];

  // Daily and weekly series without a count jump close to the range at once instead of walking from the first start.
  const days = periodDays[event.repeat];
  let period =
    days && count === null
      ? Math.max(
          0,
          Math.floor(
            (from.getTime() - duration - event.startsAt.getTime()) /
              (days * every * 86_400_000),
          ) - 1,
        )
      : 0;
  const starts: Date[] = [];
  let seen = 0;
  for (let steps = 0; steps < MAX_STEPS; steps++, period++) {
    for (const time of timesIn(period)) {
      const start = new Date(time.getTime());
      if (start < event.startsAt) continue;
      if (start >= to) return starts;
      if (event.repeatUntil && keyIn(start, zone) > event.repeatUntil)
        return starts;
      if (count !== null && seen >= count) return starts;
      seen++;
      if (overlaps(start)) {
        starts.push(start);
        if (starts.length >= MAX_OCCURRENCES) return starts;
      }
    }
  }
  return starts;
}
