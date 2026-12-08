const units: [Intl.RelativeTimeFormatUnit, number][] = [
  ["day", 86_400_000],
  ["hour", 3_600_000],
  ["minute", 60_000],
];

const format = new Intl.RelativeTimeFormat("en", { numeric: "auto" });

// "just now", "5 minutes ago", "yesterday", then a date.
export function formatRelative(date: Date, now = new Date()) {
  const ms = date.getTime() - now.getTime();
  if (Math.abs(ms) < 60_000) return "just now";
  if (Math.abs(ms) > 7 * 86_400_000) {
    return date.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
  }
  for (const [unit, size] of units) {
    if (Math.abs(ms) >= size) return format.format(Math.round(ms / size), unit);
  }
  return "just now";
}
