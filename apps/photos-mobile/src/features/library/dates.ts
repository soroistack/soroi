// Photos keep the wall-clock time of the place where they were taken ("YYYY-MM-DD HH:mm:ss").
// The labels read those digits as they are, so every phone shows the same day, as the web does.

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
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

function parts(day: string) {
  const [y, m, d] = day.split("-").map(Number) as [number, number, number];
  return { y, m, d, utc: Date.UTC(y, m - 1, d) };
}

/** Today on this phone, as a day key. */
export function todayKey(now = new Date()) {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

export function dayLabel(day: string, today: string) {
  const a = parts(day);
  const b = parts(today);
  const diff = Math.round((b.utc - a.utc) / 86_400_000);
  if (diff === 0) return "Today";
  if (diff === 1) return "Yesterday";
  const weekday = WEEKDAYS[new Date(a.utc).getUTCDay()];
  const base = `${weekday}, ${a.d} ${MONTHS[a.m - 1]}`;
  return a.y === b.y ? base : `${base} ${a.y}`;
}

/** "Mon, 8 Dec 2026, 14:05" for the viewer. */
export function fullLabel(takenAt: string) {
  const day = takenAt.slice(0, 10);
  const a = parts(day);
  const weekday = WEEKDAYS[new Date(a.utc).getUTCDay()];
  return `${weekday}, ${a.d} ${MONTHS[a.m - 1]} ${a.y}, ${takenAt.slice(11, 16)}`;
}

export function durationLabel(ms: number) {
  const seconds = Math.round(ms / 1000);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}
