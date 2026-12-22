// Days are counted in the phone's own time zone. The phone sends the zone to the server with every sync.

const pad = (n: number) => String(n).padStart(2, "0");

const MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];
const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export function phoneTimeZone() {
  return Intl.DateTimeFormat().resolvedOptions().timeZone;
}

/** The local day of an instant, like 2026-12-08. */
export function dayOf(instant: string | Date) {
  const d = typeof instant === "string" ? new Date(instant) : instant;
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** Local midnight at the start of a day. */
export function dayStart(day: string) {
  const [y, m, d] = day.split("-").map(Number) as [number, number, number];
  return new Date(y, m - 1, d);
}

export function addDays(day: string, days: number) {
  const d = dayStart(day);
  d.setDate(d.getDate() + days);
  return dayOf(d);
}

export function mondayOf(day: string) {
  const weekday = dayStart(day).getDay();
  return addDays(day, weekday === 0 ? -6 : 1 - weekday);
}

/** "09:30": the local time of an instant. */
export function clockOf(instant: string | Date) {
  const d = typeof instant === "string" ? new Date(instant) : instant;
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** Minutes after midnight from "9:30", "09:30" or "930". Null when it is no time. */
export function parseClock(value: string) {
  const match = /^(\d{1,2}):?(\d{2})$/.exec(value.trim());
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (hours > 23 || minutes > 59) return null;
  return hours * 60 + minutes;
}

/** The instant of a local day and a minute of it. */
export function instantAt(day: string, minutes: number) {
  const d = dayStart(day);
  d.setHours(Math.floor(minutes / 60), minutes % 60, 0, 0);
  return d.toISOString();
}

/** "1:05": hours and minutes. */
export function formatHours(ms: number) {
  const minutes = Math.floor(Math.max(0, ms) / 60_000);
  return `${Math.floor(minutes / 60)}:${pad(minutes % 60)}`;
}

/** "1:05:09": a running timer. */
export function formatTimer(ms: number) {
  const seconds = Math.floor(Math.max(0, ms) / 1000);
  const h = Math.floor(seconds / 3600);
  return `${h}:${pad(Math.floor(seconds / 60) % 60)}:${pad(seconds % 60)}`;
}

export function entryMs(
  entry: { startedAt: string; endedAt: string | null },
  now: number,
) {
  const end = entry.endedAt ? Date.parse(entry.endedAt) : now;
  return Math.max(0, end - Date.parse(entry.startedAt));
}

/** "Mon 8 Dec". */
export function formatDay(day: string) {
  const d = dayStart(day);
  return `${WEEKDAYS[d.getDay()]} ${d.getDate()} ${MONTHS[d.getMonth()]}`;
}

/** "Today", "Yesterday" or "Mon 8 Dec". */
export function dayLabel(day: string, today: string) {
  if (day === today) return "Today";
  if (day === addDays(today, -1)) return "Yesterday";
  return formatDay(day);
}

/** "8 to 14 Dec" or "29 Dec to 4 Jan". */
export function weekLabel(monday: string) {
  const a = dayStart(monday);
  const b = dayStart(addDays(monday, 6));
  return a.getMonth() === b.getMonth()
    ? `${a.getDate()} to ${b.getDate()} ${MONTHS[b.getMonth()]}`
    : `${a.getDate()} ${MONTHS[a.getMonth()]} to ${b.getDate()} ${MONTHS[b.getMonth()]}`;
}
