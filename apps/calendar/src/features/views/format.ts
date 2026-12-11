import type { DayKey, View } from "~/features/views/days";
import { TZDate } from "@date-fns/tz";
import { format } from "date-fns";
import { addDays, isDayKey, utcOfKey } from "~/features/views/days";

// date-fns, not Intl: the server and the browser must print the same text, or hydration fails.

export function clock(date: Date, timeZone: string) {
  return format(new TZDate(date, timeZone), "HH:mm");
}

const pad = (n: number) => String(n).padStart(2, "0");

// A wall-clock "HH:mm" as the person reads it: "14:30", or "2:30 PM" with the 12-hour clock.
export function wallTime(value: string, hour12: boolean) {
  if (!hour12) return value;
  const [hour = 0, minute = 0] = value.split(":").map(Number);
  return `${hour % 12 || 12}:${pad(minute)} ${hour < 12 ? "AM" : "PM"}`;
}

export function timeLabel(date: Date, timeZone: string, hour12: boolean) {
  return wallTime(clock(date, timeZone), hour12);
}

// The hour lines of the day and week views: "09:00" or "9 AM".
export function hourLabel(hour: number, hour12: boolean) {
  return hour12
    ? `${hour % 12 || 12} ${hour < 12 ? "AM" : "PM"}`
    : `${pad(hour)}:00`;
}

// A date as people in Europe write it: "24.12.2026".
export function euDate(key: DayKey) {
  return isDayKey(key) ? dayLabel(key, "dd.MM.yyyy") : "";
}

export function dayLabel(key: DayKey, pattern: string) {
  return format(new TZDate(utcOfKey(key), "UTC"), pattern);
}

// "Monday" for a date field, or nothing while the field holds no full date.
export function weekdayName(value: string) {
  return isDayKey(value) ? dayLabel(value, "EEEE") : "";
}

// The heading of a view: "December 2026", "30 Nov – 6 Dec 2026" or "Thursday, 3 December 2026".
export function viewTitle(
  view: View,
  start: DayKey,
  end: DayKey,
  anchor: DayKey,
) {
  if (view === "month") return dayLabel(anchor, "MMMM yyyy");
  if (view === "day") return dayLabel(start, "EEEE, d MMMM yyyy");
  const last = addDays(end, -1);
  if (start.slice(0, 7) === last.slice(0, 7))
    return `${dayLabel(start, "d")} – ${dayLabel(last, "d MMMM yyyy")}`;
  if (start.slice(0, 4) === last.slice(0, 4))
    return `${dayLabel(start, "d MMM")} – ${dayLabel(last, "d MMM yyyy")}`;
  return `${dayLabel(start, "d MMM yyyy")} – ${dayLabel(last, "d MMM yyyy")}`;
}
