const whole = new Intl.NumberFormat("en", { maximumFractionDigits: 0 });
const compact = new Intl.NumberFormat("en", {
  notation: "compact",
  maximumFractionDigits: 1,
});
const percent = new Intl.NumberFormat("en", {
  style: "percent",
  maximumFractionDigits: 0,
});
const percentFine = new Intl.NumberFormat("en", {
  style: "percent",
  maximumFractionDigits: 1,
});

// Full numbers up to 10,000, then 12.3K. Rows of apps stay one width.
export function formatCount(value: number) {
  return value < 10_000 ? whole.format(value) : compact.format(value);
}

export function formatChange(change: number) {
  const text = percent.format(Math.abs(change));
  if (Math.round(change * 100) === 0) return "0%";
  return change > 0 ? `+${text}` : `−${text}`;
}

export function formatRate(rate: number) {
  return percentFine.format(rate);
}

const dayFormat = new Intl.DateTimeFormat("en", {
  day: "numeric",
  month: "short",
  timeZone: "UTC",
});

export function formatDay(day: string) {
  return dayFormat.format(new Date(`${day}T00:00:00Z`));
}
