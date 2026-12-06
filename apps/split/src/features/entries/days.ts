// Entry days are plain dates ("2026-12-04"). UTC keeps them from moving a day in any time zone.

export function localToday() {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

const asDate = (day: string) => new Date(`${day}T00:00:00Z`);

export function shortDay(day: string) {
  return asDate(day).toLocaleDateString("en", {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
}

export function monthOf(day: string) {
  return asDate(day).toLocaleDateString("en", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
}
