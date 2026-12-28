import { TZDate } from "@date-fns/tz";
import { differenceInCalendarDays, format } from "date-fns";

// Photos keep the wall-clock time of the place where they were taken. The UI reads these
// strings as UTC dates, so the server and the browser print the same text in any zone.
export type DayKey = string;

export function wallDate(value: string) {
  return new TZDate(`${value.slice(0, 19).replace(" ", "T")}Z`, "UTC");
}

export function dayKeyOf(takenAt: string): DayKey {
  return takenAt.slice(0, 10);
}

export function monthKeyOf(takenAt: string) {
  return takenAt.slice(0, 7);
}

export function isValidTimeZone(value: string) {
  try {
    new Intl.DateTimeFormat("en", { timeZone: value });
    return true;
  } catch {
    return false;
  }
}

// The wall-clock time of a moment in a zone, as stored in `media.taken_at`.
export function wallClockIn(date: Date, timeZone: string) {
  return format(new TZDate(date, timeZone), "yyyy-MM-dd HH:mm:ss");
}

// "2024:07:15 14:03:22" from EXIF, "2024-07-15T14:03:22+0300" from QuickTime: both give the wall clock.
export function wallClockOf(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const match =
    /^(\d{4})[:-](\d{2})[:-](\d{2})[ T](\d{2}):(\d{2}):(\d{2})/.exec(
      value.trim(),
    );
  if (!match) return null;
  const [, y, mo, d, h, mi, s] = match;
  if (y === "0000" || Number(mo) < 1 || Number(mo) > 12) return null;
  return `${y}-${mo}-${d} ${h}:${mi}:${s}`;
}

export function todayIn(timeZone: string): DayKey {
  return wallClockIn(new Date(), timeZone).slice(0, 10);
}

export function dayLabel(day: DayKey, today: DayKey) {
  const date = wallDate(`${day} 00:00:00`);
  const diff = differenceInCalendarDays(wallDate(`${today} 00:00:00`), date);
  if (diff === 0) return "Today";
  if (diff === 1) return "Yesterday";
  return format(
    date,
    day.slice(0, 4) === today.slice(0, 4) ? "EEE, d MMM" : "EEE, d MMM yyyy",
  );
}

export function monthLabel(monthKey: string) {
  return format(wallDate(`${monthKey}-01 00:00:00`), "MMMM yyyy");
}

export function fullDateLabel(takenAt: string) {
  return format(wallDate(takenAt), "EEEE, d MMMM yyyy, HH:mm");
}

export function yearsAgoLabel(years: number) {
  return years === 1 ? "1 year ago" : `${years} years ago`;
}
