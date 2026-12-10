// Short texts for people rows. Times are local and 24-hour, as in the other Soroi apps.

const MIN = 60_000;
const HOUR = 60 * MIN;

function clock(ms: number) {
  const d = new Date(ms);
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

function sameDay(a: number, b: number) {
  return new Date(a).toDateString() === new Date(b).toDateString();
}

/** "now", "4 min ago", "2 h ago", "yesterday 18:20", "3 Dec 09:15". */
export function ago(ms: number, now = Date.now()) {
  const diff = Math.max(0, now - ms);
  if (diff < MIN) return "now";
  if (diff < HOUR) return `${Math.floor(diff / MIN)} min ago`;
  if (diff < 6 * HOUR || sameDay(ms, now))
    return `${Math.floor(diff / HOUR)} h ago`;
  if (sameDay(ms, now - 24 * HOUR)) return `yesterday ${clock(ms)}`;
  const d = new Date(ms);
  const month = d.toLocaleString("en-GB", { month: "short" });
  return `${d.getDate()} ${month} ${clock(ms)}`;
}

/** "here since 09:12" when the person has stayed on one spot for a while. */
export function stayed(since: number | null, now = Date.now()) {
  if (since === null || now - since < 15 * MIN) return null;
  return sameDay(since, now)
    ? `here since ${clock(since)}`
    : `here since ${ago(since, now)}`;
}

/** Accuracy in metres or kilometres. */
export function radius(metres: number | null) {
  if (metres === null) return null;
  return metres < 1000
    ? `±${Math.round(metres)} m`
    : `±${(metres / 1000).toFixed(1)} km`;
}

export function initials(name: string) {
  const parts = name
    .replace(/@.*/, "")
    .split(/[\s._-]+/)
    .filter(Boolean);
  const letters =
    parts.length > 1
      ? parts[0]![0]! + parts[parts.length - 1]![0]!
      : (parts[0] ?? "?").slice(0, 2);
  return letters.toUpperCase();
}

// Rosé Pine accents. One person keeps one colour on every phone.
const COLORS = [
  "#eb6f92",
  "#f6c177",
  "#ea9a97",
  "#3e8fb0",
  "#9ccfd8",
  "#c4a7e7",
  "#31748f",
  "#d7827e",
];

export function personColor(id: string) {
  let h = 0;
  for (const char of id) h = (h * 31 + char.charCodeAt(0)) >>> 0;
  return COLORS[h % COLORS.length]!;
}

/** A fix older than this shows faded on the map. */
export const STALE_MS = 30 * MIN;
