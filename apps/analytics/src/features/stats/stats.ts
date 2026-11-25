import { z } from "zod/v4";

export const TREND_DAYS = 14;
export const LIVE_MINUTES = 5;

export const ranges = { "7d": 7, "30d": 30 } as const;
export type Range = keyof typeof ranges;
export const rangeSchema = z.enum(["7d", "30d"]).catch("7d");

export const sortSchema = z
  .enum(["visitors", "change", "name"])
  .catch("visitors");
export type Sort = z.infer<typeof sortSchema>;

export const chartModeSchema = z.enum(["visitors", "growth"]).catch("visitors");
export type ChartMode = z.infer<typeof chartModeSchema>;

// UTC days, oldest first, ending today.
export function dayKeys(now: Date, days: number) {
  const today = Date.UTC(
    now.getUTCFullYear(),
    now.getUTCMonth(),
    now.getUTCDate(),
  );
  return Array.from({ length: days }, (_, i) =>
    new Date(today - (days - 1 - i) * 86_400_000).toISOString().slice(0, 10),
  );
}

export function startOfDay(day: string) {
  return new Date(`${day}T00:00:00.000Z`);
}

export function fillDays(keys: string[], counts: Map<string, number>) {
  return keys.map((day) => counts.get(day) ?? 0);
}

function sum(values: number[]) {
  return values.reduce((total, value) => total + value, 0);
}

// Change of `current` against `previous` as a fraction. null when there is nothing to compare with.
export function changeOf(current: number, previous: number) {
  if (previous === 0) return current === 0 ? 0 : null;
  return (current - previous) / previous;
}

export type Mover = "up" | "down" | null;

// A big move is ±30 % or more on enough traffic to mean something.
export function moverOf(current: number, previous: number): Mover {
  const change = changeOf(current, previous);
  if (change === null || current + previous < 20) return null;
  if (change >= 0.3) return "up";
  if (change <= -0.3) return "down";
  return null;
}

// `daily` holds TREND_DAYS values, oldest first. The last 7 are this week, the 7 before are last week.
export function summarizeTrend(daily: number[]) {
  const current = sum(daily.slice(-7));
  const previous = sum(daily.slice(-14, -7));
  return {
    today: daily.at(-1) ?? 0,
    current,
    previous,
    change: changeOf(current, previous),
    mover: moverOf(current, previous),
  };
}

export interface OverviewRow {
  id: string;
  name: string;
  domain: string;
  tag: string;
  live: number;
  daily: number[];
  today: number;
  current: number;
  previous: number;
  change: number | null;
  mover: Mover;
}

export function sortRows(rows: OverviewRow[], sort: Sort) {
  const sorted = [...rows];
  if (sort === "name")
    return sorted.sort((a, b) => a.name.localeCompare(b.name));
  if (sort === "change") {
    // Apps without a previous week sort first: they are new.
    const key = (row: OverviewRow) =>
      row.change ?? (row.current > 0 ? Infinity : -Infinity);
    return sorted.sort((a, b) => key(b) - key(a));
  }
  return sorted.sort((a, b) => b.current - a.current || b.today - a.today);
}

export function totalsOf(rows: OverviewRow[]) {
  const daily = Array.from({ length: TREND_DAYS }, (_, i) =>
    sum(rows.map((row) => row.daily[i] ?? 0)),
  );
  return {
    ...summarizeTrend(daily),
    daily,
    live: sum(rows.map((row) => row.live)),
  };
}

export function tagsOf(rows: OverviewRow[]) {
  return [...new Set(rows.map((row) => row.tag).filter(Boolean))].sort();
}

// Each day as a percentage of the app's own average, so apps of any size compare on one scale.
export function indexSeries(values: number[]) {
  const average = sum(values) / (values.length || 1);
  return values.map((value) => (average ? (value / average) * 100 : 0));
}
