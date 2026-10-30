import type { CardStatus, UnpaidStage } from "~/features/billing/billing";
import type { MarginInterval } from "~/features/billing/server/margin";
import type { DbOrTx } from "~/platform/db";
import {
  and,
  count,
  eq,
  gt,
  gte,
  inArray,
  isNull,
  lt,
  or,
  sum,
} from "drizzle-orm";
import {
  accrueMonth,
  monthKey,
  startOfMonthUtc,
  startOfNextMonthUtc,
  startOfPreviousMonthUtc,
} from "~/features/billing/server/accrual";
import { marginByKind } from "~/features/billing/server/margin";
import {
  BillingPeriod,
  OneOffInvoice,
  UsageInterval,
  WorkspaceBilling,
} from "~/features/billing/server/schema";

// Every usage interval that overlaps the month of `at`, across all workspaces or the listed ones.
// Uses usage_interval_ended_idx.
function platformMonthUsage(db: DbOrTx, at: Date, workspaceIds?: string[]) {
  return db
    .select({
      workspaceId: UsageInterval.workspaceId,
      resourceRef: UsageInterval.resourceRef,
      kind: UsageInterval.kind,
      label: UsageInterval.label,
      quantity: UsageInterval.quantity,
      hourlyMillicents: UsageInterval.hourlyMillicents,
      monthlyCents: UsageInterval.monthlyCents,
      netHourlyMillicents: UsageInterval.netHourlyMillicents,
      netMonthlyCents: UsageInterval.netMonthlyCents,
      startedAt: UsageInterval.startedAt,
      endedAt: UsageInterval.endedAt,
    })
    .from(UsageInterval)
    .where(
      and(
        workspaceIds
          ? inArray(UsageInterval.workspaceId, workspaceIds)
          : undefined,
        lt(UsageInterval.startedAt, startOfNextMonthUtc(at)),
        or(
          isNull(UsageInterval.endedAt),
          gt(UsageInterval.endedAt, startOfMonthUtc(at)),
        ),
      ),
    );
}

function projectedByWorkspace(
  intervals: (MarginInterval & { workspaceId: string })[],
  now: Date,
) {
  const grouped = new Map<string, MarginInterval[]>();
  for (const interval of intervals) {
    const list = grouped.get(interval.workspaceId) ?? [];
    list.push(interval);
    grouped.set(interval.workspaceId, list);
  }
  return new Map(
    [...grouped].map(([workspaceId, list]) => [
      workspaceId,
      accrueMonth(list, now, startOfNextMonthUtc(now)).totalCents,
    ]),
  );
}

async function oneOffRevenue(db: DbOrTx, from: Date, until: Date) {
  const [row] = await db
    .select({ cents: sum(OneOffInvoice.amountCents), total: count() })
    .from(OneOffInvoice)
    .where(
      and(
        eq(OneOffInvoice.status, "paid"),
        gte(OneOffInvoice.paidAt, from),
        lt(OneOffInvoice.paidAt, until),
      ),
    );
  return { cents: Number(row?.cents ?? 0), invoices: row?.total ?? 0 };
}

// Platform money for the superadmin: ledger revenue, margin, invoices, cards and unpaid stages.
// Net costs and the markup stay on the server: only operator procedures return this.
export async function platformBillingOverview(
  db: DbOrTx,
  input: { now: Date; markupBasisPoints: number },
) {
  const { now } = input;
  const monthStart = startOfMonthUtc(now);
  const previousMonth = startOfPreviousMonthUtc(now);
  const intervals = await platformMonthUsage(db, now);

  const [periods, cards, stages, domainThisMonth, domainLastMonth] =
    await Promise.all([
      db
        .select({
          status: BillingPeriod.status,
          total: count(),
          cents: sum(BillingPeriod.totalCents),
        })
        .from(BillingPeriod)
        .where(eq(BillingPeriod.month, monthKey(previousMonth)))
        .groupBy(BillingPeriod.status),
      db
        .select({ status: WorkspaceBilling.cardStatus, total: count() })
        .from(WorkspaceBilling)
        .groupBy(WorkspaceBilling.cardStatus),
      db
        .select({ stage: WorkspaceBilling.unpaidStage, total: count() })
        .from(WorkspaceBilling)
        .groupBy(WorkspaceBilling.unpaidStage),
      oneOffRevenue(db, monthStart, startOfNextMonthUtc(now)),
      oneOffRevenue(db, previousMonth, monthStart),
    ]);

  const invoice = (status: string) => {
    const row = periods.find((entry) => entry.status === status);
    return { count: row?.total ?? 0, cents: Number(row?.cents ?? 0) };
  };
  const cardCount = (status: CardStatus) =>
    cards.find((entry) => entry.status === status)?.total ?? 0;
  const stageCount = (stage: UnpaidStage) =>
    stages.find((entry) => entry.stage === stage)?.total ?? 0;

  return {
    month: monthKey(now),
    monthToDateCents: accrueMonth(intervals, now, now).totalCents,
    projectedCents: accrueMonth(intervals, now, startOfNextMonthUtc(now))
      .totalCents,
    margin: marginByKind(intervals, {
      from: now,
      until: now,
      currentMarkupBasisPoints: input.markupBasisPoints,
    }),
    projectedByWorkspace: projectedByWorkspace(intervals, now),
    lastMonth: {
      month: monthKey(previousMonth),
      paid: invoice("paid"),
      failed: invoice("failed"),
      open: invoice("open"),
    },
    domains: { thisMonth: domainThisMonth, lastMonth: domainLastMonth },
    cards: { active: cardCount("active"), failed: cardCount("failed") },
    unpaid: {
      pastDue: stageCount("past_due"),
      blocked: stageCount("blocked"),
      powerOff: stageCount("power_off"),
      delete: stageCount("delete"),
    },
  };
}

// Superadmin workspace table: card, unpaid stage and projected month per workspace.
export async function workspaceBillingSummaries(
  db: DbOrTx,
  workspaceIds: string[],
  now: Date,
) {
  const result = new Map<
    string,
    { cardStatus: CardStatus; unpaidStage: UnpaidStage; projectedCents: number }
  >();
  if (workspaceIds.length === 0) return result;
  const [billingRows, intervals] = await Promise.all([
    db
      .select({
        workspaceId: WorkspaceBilling.workspaceId,
        cardStatus: WorkspaceBilling.cardStatus,
        unpaidStage: WorkspaceBilling.unpaidStage,
      })
      .from(WorkspaceBilling)
      .where(inArray(WorkspaceBilling.workspaceId, workspaceIds)),
    platformMonthUsage(db, now, workspaceIds),
  ]);
  const projected = projectedByWorkspace(intervals, now);
  const billing = new Map(billingRows.map((row) => [row.workspaceId, row]));
  for (const workspaceId of workspaceIds) {
    const row = billing.get(workspaceId);
    result.set(workspaceId, {
      cardStatus: row?.cardStatus ?? "none",
      unpaidStage: row?.unpaidStage ?? "none",
      projectedCents: projected.get(workspaceId) ?? 0,
    });
  }
  return result;
}
