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
// Times past `nowMs` (a clock that runs behind, or a change made after the render) read "just now".
export function relativeTime(unix: number, nowMs: number) {
  const diff = Math.min(0, unix - nowMs / 1000);
  for (const [unit, seconds] of units) {
    if (Math.abs(diff) >= seconds)
      return format.format(Math.round(diff / seconds), unit);
  }
  return "just now";
}
