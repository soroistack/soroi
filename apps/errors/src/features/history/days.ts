// Day keys are YYYY-MM-DD in UTC, like monitor_day.day.
export const HISTORY_DAYS = 90;

export type DayCounts = {
  day: string;
  checks: number;
  down: number;
  degraded: number;
  maintenance: number;
  responseMsTotal: number;
  responses: number;
};

export type DayState =
  | "none"
  | "operational"
  | "degraded"
  | "down"
  | "maintenance";

export type DayBar = { day: string; state: DayState; uptime: number | null };

export function dayKey(date: Date) {
  return date.toISOString().slice(0, 10);
}

export function addDays(day: string, amount: number) {
  const date = new Date(`${day}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + amount);
  return dayKey(date);
}

// Checks during maintenance do not count. Degraded counts as up.
export function uptimeOf(
  rows: Pick<DayCounts, "checks" | "down" | "maintenance">[],
) {
  let counted = 0;
  let down = 0;
  for (const row of rows) {
    counted += row.checks - row.maintenance;
    down += row.down;
  }
  return counted > 0 ? (counted - down) / counted : null;
}

export function averageMs(
  rows: Pick<DayCounts, "responseMsTotal" | "responses">[],
) {
  let total = 0;
  let count = 0;
  for (const row of rows) {
    total += row.responseMsTotal;
    count += row.responses;
  }
  return count > 0 ? Math.round(total / count) : null;
}

function dayState(row: DayCounts | undefined): DayState {
  if (!row || row.checks === 0) return "none";
  if (row.down > 0) return "down";
  if (row.degraded > 0) return "degraded";
  if (row.maintenance > 0) return "maintenance";
  return "operational";
}

// One bar per day, oldest first, ending today.
export function dayBars(
  rows: DayCounts[],
  today: string,
  days = HISTORY_DAYS,
): DayBar[] {
  const byDay = new Map(rows.map((row) => [row.day, row]));
  return Array.from({ length: days }, (_, index) => {
    const day = addDays(today, index - days + 1);
    const row = byDay.get(day);
    return {
      day,
      state: dayState(row),
      uptime: row ? uptimeOf([row]) : null,
    };
  });
}

// Uptime of the days from `today - days + 1` to today.
export function uptimeSince(rows: DayCounts[], today: string, days: number) {
  const from = addDays(today, -days + 1);
  return uptimeOf(rows.filter((row) => row.day >= from && row.day <= today));
}

// 99.95% shows as "99.95%", 100% as "100%". Two decimals hide no downtime behind a round 100.
export function formatUptime(value: number | null) {
  if (value === null) return "No data";
  const percent = Math.floor(value * 10000) / 100;
  return `${percent === 100 ? "100" : percent.toFixed(2)}%`;
}
