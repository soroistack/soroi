// Times show in the person's zone from the session, on the server and in the browser alike.

export function timeLabel(date: Date, timeZone: string) {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone,
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

export function dayKey(date: Date, timeZone: string) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

export function dayLabel(date: Date, timeZone: string, now = new Date()) {
  const key = dayKey(date, timeZone);
  if (key === dayKey(now, timeZone)) return "Today";
  if (key === dayKey(new Date(now.getTime() - 86_400_000), timeZone))
    return "Yesterday";
  const sameYear = key.slice(0, 4) === dayKey(now, timeZone).slice(0, 4);
  return new Intl.DateTimeFormat("en-GB", {
    timeZone,
    weekday: "long",
    day: "numeric",
    month: "long",
    ...(sameYear ? {} : { year: "numeric" }),
  }).format(date);
}

/** "14:05" today, "Yesterday", else "7 Dec". For lists. */
export function listStamp(date: Date, timeZone: string, now = new Date()) {
  const day = dayLabel(date, timeZone, now);
  if (day === "Today") return timeLabel(date, timeZone);
  if (day === "Yesterday") return day;
  return new Intl.DateTimeFormat("en-GB", {
    timeZone,
    day: "numeric",
    month: "short",
  }).format(date);
}

/** "14:05" today, "Yesterday 14:05", else "7 Dec 14:05". */
export function shortStamp(date: Date, timeZone: string, now = new Date()) {
  const day = dayLabel(date, timeZone, now);
  if (day === "Today") return timeLabel(date, timeZone);
  if (day === "Yesterday") return `Yesterday ${timeLabel(date, timeZone)}`;
  return `${new Intl.DateTimeFormat("en-GB", { timeZone, day: "numeric", month: "short" }).format(date)} ${timeLabel(date, timeZone)}`;
}
