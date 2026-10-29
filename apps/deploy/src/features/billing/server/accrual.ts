import type { UsageKind } from "~/features/billing/billing";

const HOUR_MS = 60 * 60 * 1000;

export interface PricedInterval {
  resourceRef: string;
  kind: UsageKind;
  label: string;
  quantity: number;
  hourlyMillicents: number;
  monthlyCents: number;
  startedAt: Date;
  endedAt: Date | null;
}

export interface AccruedLine {
  resourceRef: string;
  kind: UsageKind;
  label: string;
  quantity: number;
  cents: number;
  // The highest monthly price of the resource in this month.
  monthlyCents: number;
  running: boolean;
}

export function startOfMonthUtc(at: Date) {
  return new Date(Date.UTC(at.getUTCFullYear(), at.getUTCMonth(), 1));
}

export function startOfNextMonthUtc(at: Date) {
  return new Date(Date.UTC(at.getUTCFullYear(), at.getUTCMonth() + 1, 1));
}

export function startOfPreviousMonthUtc(at: Date) {
  return new Date(Date.UTC(at.getUTCFullYear(), at.getUTCMonth() - 1, 1));
}

// "2026-10" for any time in October 2026 (UTC).
export function monthKey(at: Date) {
  return at.toISOString().slice(0, 7);
}

export function monthStartOfKey(key: string) {
  const [year, month] = key.split("-").map(Number);
  if (!year || !month) throw new Error(`Invalid month key: ${key}`);
  return new Date(Date.UTC(year, month - 1, 1));
}

// Cost of one interval between from and until. Every started hour counts in full.
// The result never exceeds the monthly price, as Hetzner bills.
export function segmentCents(
  interval: PricedInterval,
  from: Date,
  until: Date,
) {
  const start = Math.max(interval.startedAt.getTime(), from.getTime());
  const end = Math.min(
    interval.endedAt?.getTime() ?? until.getTime(),
    until.getTime(),
  );
  if (end <= start) return 0;
  const hours = Math.ceil((end - start) / HOUR_MS);
  return Math.min(
    interval.monthlyCents,
    Math.ceil((hours * interval.hourlyMillicents) / 1000),
  );
}

// Cost per resource from the start of the month containing `from` until `until`.
// `until` must not be later than the start of the next month. Running intervals accrue up to `until`.
// One resource can have several intervals (e.g. after a resize). Its month total is capped at its highest monthly price.
export function accrueMonth(
  intervals: readonly PricedInterval[],
  from: Date,
  until: Date,
) {
  const monthStart = startOfMonthUtc(from);
  const monthEnd = startOfNextMonthUtc(from);
  if (until.getTime() > monthEnd.getTime()) {
    throw new Error("accrueMonth covers one calendar month at most.");
  }
  const byRef = new Map<string, AccruedLine>();
  const sorted = [...intervals].sort(
    (a, b) => a.startedAt.getTime() - b.startedAt.getTime(),
  );
  for (const interval of sorted) {
    const overlaps =
      interval.startedAt.getTime() < until.getTime() &&
      (interval.endedAt === null ||
        interval.endedAt.getTime() > monthStart.getTime());
    if (!overlaps) continue;
    const cents = segmentCents(interval, monthStart, until);
    const running =
      interval.endedAt === null ||
      interval.endedAt.getTime() >= until.getTime();
    const existing = byRef.get(interval.resourceRef);
    const monthlyCents = Math.max(
      existing?.monthlyCents ?? 0,
      interval.monthlyCents,
    );
    byRef.set(interval.resourceRef, {
      resourceRef: interval.resourceRef,
      kind: interval.kind,
      label: interval.label,
      quantity: interval.quantity,
      monthlyCents,
      cents: Math.min(monthlyCents, (existing?.cents ?? 0) + cents),
      running: running || (existing?.running ?? false),
    });
  }
  const lines = [...byRef.values()];
  return {
    lines,
    totalCents: lines.reduce((sum, entry) => sum + entry.cents, 0),
  };
}

export type MonthAccrual = ReturnType<typeof accrueMonth>;

// The month so far, up to now.
export function monthToDateOf(intervals: readonly PricedInterval[], now: Date) {
  return accrueMonth(intervals, now, now);
}

// The full month if every running resource keeps running until the month ends.
export function projectedMonthOf(
  intervals: readonly PricedInterval[],
  now: Date,
) {
  return accrueMonth(intervals, now, startOfNextMonthUtc(now));
}
