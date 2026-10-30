import type { UsageKind } from "~/features/billing/billing";
import type { PricedInterval } from "~/features/billing/server/accrual";
import { accrueMonth } from "~/features/billing/server/accrual";

const BASIS_POINTS = 10_000;

// A selling price is the net price times (1 + markup), rounded up. This turns it back into the net
// price, rounded down. When the net price is a whole unit, the result is exact.
export function netOfSelling(selling: number, markupBasisPoints: number) {
  return Math.floor(
    (selling * BASIS_POINTS) / (BASIS_POINTS + markupBasisPoints),
  );
}

export interface MarginInterval extends PricedInterval {
  netHourlyMillicents: number | null;
  netMonthlyCents: number | null;
}

export interface KindMargin {
  kind: UsageKind;
  revenueCents: number;
  costCents: number;
  marginCents: number;
  // True when some intervals had no stored net price and the current markup estimated it.
  estimated: boolean;
}

// Selling price against Hetzner's net cost per line kind, for the month that contains `from`,
// accrued up to `until`. Cost follows Hetzner's rules: hourly, capped at the monthly price.
export function marginByKind(
  intervals: readonly MarginInterval[],
  options: { from: Date; until: Date; currentMarkupBasisPoints: number },
) {
  const estimatedRefs = new Set<string>();
  const costIntervals = intervals.map((interval) => {
    if (
      interval.netHourlyMillicents !== null &&
      interval.netMonthlyCents !== null
    ) {
      return {
        ...interval,
        hourlyMillicents: interval.netHourlyMillicents,
        monthlyCents: interval.netMonthlyCents,
      };
    }
    estimatedRefs.add(interval.resourceRef);
    return {
      ...interval,
      hourlyMillicents: netOfSelling(
        interval.hourlyMillicents,
        options.currentMarkupBasisPoints,
      ),
      monthlyCents: netOfSelling(
        interval.monthlyCents,
        options.currentMarkupBasisPoints,
      ),
    };
  });
  const revenue = accrueMonth(intervals, options.from, options.until);
  const cost = accrueMonth(costIntervals, options.from, options.until);
  const costByRef = new Map(
    cost.lines.map((line) => [line.resourceRef, line.cents]),
  );

  const byKind = new Map<UsageKind, KindMargin>();
  for (const line of revenue.lines) {
    const entry = byKind.get(line.kind) ?? {
      kind: line.kind,
      revenueCents: 0,
      costCents: 0,
      marginCents: 0,
      estimated: false,
    };
    const lineCost = costByRef.get(line.resourceRef) ?? 0;
    entry.revenueCents += line.cents;
    entry.costCents += lineCost;
    entry.marginCents = entry.revenueCents - entry.costCents;
    entry.estimated ||= estimatedRefs.has(line.resourceRef);
    byKind.set(line.kind, entry);
  }
  const kinds = [...byKind.values()].sort(
    (a, b) => b.revenueCents - a.revenueCents,
  );
  const revenueCents = kinds.reduce(
    (sum, entry) => sum + entry.revenueCents,
    0,
  );
  const costCents = kinds.reduce((sum, entry) => sum + entry.costCents, 0);
  return {
    kinds,
    revenueCents,
    costCents,
    marginCents: revenueCents - costCents,
    estimated: kinds.some((entry) => entry.estimated),
  };
}
