const units: [Intl.RelativeTimeFormatUnit, number][] = [
  ["year", 31536000],
  ["month", 2592000],
  ["week", 604800],
  ["day", 86400],
  ["hour", 3600],
  ["minute", 60],
];

const format = new Intl.RelativeTimeFormat("en", { numeric: "auto" });

// "3 days ago" from unix seconds, counted from `nowMs` so the server and the browser render the same text.
export function relativeTime(unix: number, nowMs: number) {
  const diff = unix - nowMs / 1000;
  for (const [unit, seconds] of units) {
    if (Math.abs(diff) >= seconds)
      return format.format(Math.round(diff / seconds), unit);
  }
  return "just now";
}
