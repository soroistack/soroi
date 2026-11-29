// Date maths in UTC on "YYYY-MM-DD" strings, so server and client build the same grid.

export function parseDay(day: string) {
  const [year = 1970, month = 1, date = 1] = day.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, date));
}

export function formatDay(date: Date) {
  return date.toISOString().slice(0, 10);
}

export function addMonths(month: string, delta: number) {
  const date = parseDay(`${month}-01`);
  date.setUTCMonth(date.getUTCMonth() + delta);
  return formatDay(date).slice(0, 7);
}

// Six weeks starting on the Monday on or before the 1st of the month.
export function monthGrid(month: string) {
  const first = parseDay(`${month}-01`);
  const offset = (first.getUTCDay() + 6) % 7;
  const start = new Date(first);
  start.setUTCDate(first.getUTCDate() - offset);
  return Array.from({ length: 42 }, (_, index) => {
    const date = new Date(start);
    date.setUTCDate(start.getUTCDate() + index);
    return formatDay(date);
  });
}
