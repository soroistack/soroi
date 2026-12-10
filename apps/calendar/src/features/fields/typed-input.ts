import type { DayKey } from "~/features/views/days";
import { isDayKey } from "~/features/views/days";

const pad = (n: number) => String(n).padStart(2, "0");

/**
 * A typed date, day first: "24.12.2026", "24.12.26", "24.12" (in `year`), "24/12/2026" or
 * "2026-12-24". Null when it is not a real date.
 */
export function parseTypedDate(text: string, year: number): DayKey | null {
  const value = text.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return realDay(value);
  const match =
    /^(\d{1,2})[./\-\s](\d{1,2})(?:[./\-\s](\d{2}|\d{4}))?\.?$/.exec(value);
  if (!match) return null;
  const day = Number(match[1]);
  const month = Number(match[2]);
  const typedYear = match[3];
  const fullYear = !typedYear
    ? year
    : typedYear.length === 2
      ? 2000 + Number(typedYear)
      : Number(typedYear);
  return realDay(`${fullYear}-${pad(month)}-${pad(day)}`);
}

// Date.parse accepts 31 February, so the key must come back unchanged.
function realDay(key: string): DayKey | null {
  return isDayKey(key) &&
    new Date(`${key}T00:00:00Z`).toISOString().slice(0, 10) === key
    ? key
    : null;
}

/**
 * A typed clock time as "HH:mm": "9", "930", "9:30", "9.30", "21:30", "9pm" or "9:30 PM".
 * Without AM or PM it is read as 24-hour. Null when it is not a time.
 */
export function parseTypedTime(text: string): string | null {
  const value = text.trim().toLowerCase().replace(/\s+/g, "");
  const match = /^(\d{1,2})(?:[:.h]?(\d{2}))?(am|pm|a|p)?$/.exec(value);
  if (!match) return null;
  let hour = Number(match[1]);
  const minute = Number(match[2] ?? 0);
  const half = match[3]?.[0];
  if (minute > 59) return null;
  if (half) {
    if (hour < 1 || hour > 12) return null;
    hour = (hour % 12) + (half === "p" ? 12 : 0);
  } else if (hour > 23) return null;
  return `${pad(hour)}:${pad(minute)}`;
}
