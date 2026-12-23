import { TZDate } from "@date-fns/tz";
import { format } from "date-fns";

// A calendar day as "YYYY-MM-DD". Day math runs on these keys in UTC, so it never meets a DST gap.
export type DayKey = string;

export const VIEWS = ["day", "week", "month"] as const;

export type View = (typeof VIEWS)[number];

// The spot under the mouse pointer: an index into the shown days, so paging keeps the column.
// Minutes are null on a whole-day spot.
export type PointedSlot = { dayIndex: number; minutes: number | null };

const DAY_MS = 86_400_000;

export function isDayKey(value: string) {
  return (
    /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    !Number.isNaN(Date.parse(`${value}T00:00:00Z`))
  );
}

export function utcOfKey(key: DayKey) {
  return new Date(`${key}T00:00:00Z`);
}

export function keyOfUtc(date: Date): DayKey {
  return date.toISOString().slice(0, 10);
}

export function addDays(key: DayKey, days: number): DayKey {
  return keyOfUtc(new Date(utcOfKey(key).getTime() + days * DAY_MS));
}

export function daysBetween(from: DayKey, to: DayKey) {
  return Math.round(
    (utcOfKey(to).getTime() - utcOfKey(from).getTime()) / DAY_MS,
  );
}

// Weeks start on Monday.
export function weekday(key: DayKey) {
  return (utcOfKey(key).getUTCDay() + 6) % 7;
}

export function addMonths(key: DayKey, months: number): DayKey {
  const [y, m] = key.split("-").map(Number) as [number, number];
  const first = new Date(Date.UTC(y, m - 1 + months, 1));
  const last = new Date(Date.UTC(y, m + months, 0)).getUTCDate();
  const day = Math.min(Number(key.slice(8)), last);
  return keyOfUtc(new Date(first.getTime() + (day - 1) * DAY_MS));
}

export function keyIn(date: Date, timeZone: string): DayKey {
  return format(new TZDate(date, timeZone), "yyyy-MM-dd");
}

export function todayIn(timeZone: string): DayKey {
  return keyIn(new Date(), timeZone);
}

// The instant a day starts in the time zone.
export function dayStart(key: DayKey, timeZone: string): Date {
  const [y, m, d] = key.split("-").map(Number) as [number, number, number];
  return new Date(new TZDate(y, m - 1, d, timeZone).getTime());
}

// The days a view shows. The range ends before `end`.
export function viewDays(view: View, anchor: DayKey) {
  if (view === "day") return { start: anchor, end: addDays(anchor, 1) };
  if (view === "week") {
    const start = addDays(anchor, -weekday(anchor));
    return { start, end: addDays(start, 7) };
  }
  const first = `${anchor.slice(0, 7)}-01`;
  const start = addDays(first, -weekday(first));
  const afterMonth = addMonths(first, 1);
  const weeks = Math.ceil(daysBetween(start, afterMonth) / 7);
  return { start, end: addDays(start, weeks * 7) };
}

export function dayList(start: DayKey, end: DayKey): DayKey[] {
  return Array.from({ length: daysBetween(start, end) }, (_, i) =>
    addDays(start, i),
  );
}

// The anchor of the next or previous page of a view.
export function step(view: View, anchor: DayKey, direction: 1 | -1) {
  if (view === "day") return addDays(anchor, direction);
  if (view === "week") return addDays(anchor, 7 * direction);
  return addMonths(anchor, direction);
}

export function isValidTimeZone(value: string) {
  try {
    new Intl.DateTimeFormat("en", { timeZone: value });
    return true;
  } catch {
    return false;
  }
}
