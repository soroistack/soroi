const UNITS: [number, string][] = [
  [86_400_000, "d"],
  [3_600_000, "h"],
  [60_000, "min"],
];

// `now` comes from the server response, so the server and the browser render the same text.
export function formatRelative(value: Date, now: Date) {
  const diff = now.getTime() - value.getTime();
  for (const [size, unit] of UNITS) {
    if (diff >= size) return `${Math.floor(diff / size)} ${unit} ago`;
  }
  return "just now";
}

export function formatCount(value: number) {
  return value >= 1000 ? `${(value / 1000).toFixed(1)}k` : String(value);
}
