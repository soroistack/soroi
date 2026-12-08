import { z } from "zod/v4";

export const MONTH = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/);

// `?month=2026-12` on the calendar. Without it the calendar shows this month.
export function parseMonth(search: Record<string, unknown>): {
  month?: string;
} {
  const parsed = MONTH.safeParse(search.month);
  return parsed.success ? { month: parsed.data } : {};
}

// The month before or after a "YYYY-MM" month.
export function shiftMonth(month: string, by: number) {
  const [year, number] = month.split("-").map(Number) as [number, number];
  const date = new Date(Date.UTC(year, number - 1 + by, 1));
  return date.toISOString().slice(0, 7);
}
