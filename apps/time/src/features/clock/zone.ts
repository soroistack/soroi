// Wall-clock dates and times in a time zone. A date is "YYYY-MM-DD", a time is "HH:MM".
// Browser and server share these, so the week a person sees is the same on both.

export const DEFAULT_TIME_ZONE = "Europe/Tallinn";

const formatters = new Map<string, Intl.DateTimeFormat>();

function formatter(timeZone: string) {
  let format = formatters.get(timeZone);
  if (!format) {
    format = new Intl.DateTimeFormat("en-CA", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hourCycle: "h23",
    });
    formatters.set(timeZone, format);
  }
  return format;
}

function wallClock(instant: Date, timeZone: string) {
  const out: Record<string, string> = {};
  for (const part of formatter(timeZone).formatToParts(instant)) {
    out[part.type] = part.value;
  }
  return {
    year: Number(out.year),
    month: Number(out.month),
    day: Number(out.day),
    hour: Number(out.hour),
    minute: Number(out.minute),
    second: Number(out.second),
  };
}

const pad = (value: number) => String(value).padStart(2, "0");

export function isTimeZone(value: string) {
  try {
    formatter(value);
    return true;
  } catch {
    return false;
  }
}

export function localDate(instant: Date, timeZone: string) {
  const at = wallClock(instant, timeZone);
  return `${at.year}-${pad(at.month)}-${pad(at.day)}`;
}

export function localTime(instant: Date, timeZone: string) {
  const at = wallClock(instant, timeZone);
  return `${pad(at.hour)}:${pad(at.minute)}`;
}

function offsetAt(ms: number, timeZone: string) {
  const at = wallClock(new Date(ms), timeZone);
  const seconds = Math.floor(ms / 1000) * 1000;
  return (
    Date.UTC(at.year, at.month - 1, at.day, at.hour, at.minute, at.second) -
    seconds
  );
}

// The instant of a wall-clock time. In the hour a DST change skips, it gives the time after the jump.
export function zonedTime(date: string, time: string, timeZone: string) {
  const [year = 0, month = 1, day = 1] = date.split("-").map(Number);
  const [hour = 0, minute = 0] = time.split(":").map(Number);
  const wall = Date.UTC(year, month - 1, day, hour, minute);
  const first = wall - offsetAt(wall, timeZone);
  return new Date(wall - offsetAt(first, timeZone));
}

export function startOfDay(date: string, timeZone: string) {
  return zonedTime(date, "00:00", timeZone);
}

export function addDays(date: string, days: number) {
  const at = new Date(`${date}T00:00:00Z`);
  at.setUTCDate(at.getUTCDate() + days);
  return at.toISOString().slice(0, 10);
}

// Weeks start on Monday.
export function mondayOf(date: string) {
  const weekday = new Date(`${date}T00:00:00Z`).getUTCDay();
  return addDays(date, -((weekday + 6) % 7));
}

export function weekDays(monday: string) {
  return Array.from({ length: 7 }, (_, index) => addDays(monday, index));
}

export function firstOfMonth(date: string) {
  return `${date.slice(0, 7)}-01`;
}

export function lastOfMonth(date: string) {
  const [year = 0, month = 1] = date.split("-").map(Number);
  return new Date(Date.UTC(year, month, 0)).toISOString().slice(0, 10);
}

export function isDate(value: string) {
  return (
    /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    !Number.isNaN(Date.parse(`${value}T00:00:00Z`)) &&
    new Date(`${value}T00:00:00Z`).toISOString().startsWith(value)
  );
}

const dayLabel = new Intl.DateTimeFormat("en-GB", {
  weekday: "short",
  day: "numeric",
  month: "short",
  timeZone: "UTC",
});
const shortLabel = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  timeZone: "UTC",
});
const yearLabel = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});

// "Mon 1 Dec"
export function formatDay(date: string) {
  return dayLabel.format(new Date(`${date}T00:00:00Z`));
}

// "Mon 1"
export function formatWeekday(date: string) {
  return formatDay(date).replace(/ \S+$/, "");
}

// "1 Dec" or, with the year, "1 Dec 2026"
export function formatDate(date: string, withYear = false) {
  return (withYear ? yearLabel : shortLabel).format(
    new Date(`${date}T00:00:00Z`),
  );
}

// "1 – 7 Dec" style ranges without dashes: "1 Dec to 7 Dec 2026"
export function formatRange(from: string, to: string) {
  if (from === to) return formatDate(from, true);
  return `${formatDate(from)} to ${formatDate(to, true)}`;
}
