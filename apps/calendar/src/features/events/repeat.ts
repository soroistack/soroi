import { TZDate } from "@date-fns/tz";
import { addDays, addMonths, addWeeks, addYears } from "date-fns";
import { keyIn } from "~/features/views/days";

export const REPEATS = [
  "none",
  "daily",
  "weekly",
  "monthly",
  "yearly",
] as const;

export type Repeat = (typeof REPEATS)[number];

export const repeatLabels: Record<Repeat, string> = {
  none: "Does not repeat",
  daily: "Every day",
  weekly: "Every week",
  monthly: "Every month",
  yearly: "Every year",
};

export type Repeating = {
  startsAt: Date;
  endsAt: Date;
  allDay: boolean;
  repeat: Repeat;
  repeatUntil: string | null;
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
  const next = shift[event.repeat];
  // Daily and weekly events jump close to the range at once instead of walking from the first start.
  const days = periodDays[event.repeat];
  let n = days
    ? Math.max(
        0,
        Math.floor(
          (from.getTime() - duration - event.startsAt.getTime()) /
            (days * 86_400_000),
        ) - 1,
      )
    : 0;
  const starts: Date[] = [];
  for (let steps = 0; steps < MAX_STEPS; steps++, n++) {
    const start = new Date(next(first, n).getTime());
    if (start >= to) break;
    if (event.repeatUntil && keyIn(start, zone) > event.repeatUntil) break;
    if (overlaps(start)) {
      starts.push(start);
      if (starts.length >= MAX_OCCURRENCES) break;
    }
  }
  return starts;
}
