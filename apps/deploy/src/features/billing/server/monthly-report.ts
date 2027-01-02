import type { BillingCharge } from "@soroi/suite/billing";
import type { DbOrTx } from "~/platform/db";
import { and, eq, gt, isNull, lt, or } from "drizzle-orm";
import { readAccountBilling } from "~/features/billing/server/account-billing";
import {
  accrueMonth,
  monthKey,
  startOfNextMonthUtc,
  startOfPreviousMonthUtc,
} from "~/features/billing/server/accrual";
import { listMonthUsage } from "~/features/billing/server/ledger";
import { BillingPeriod, UsageInterval } from "~/features/billing/server/schema";

async function closeMonth(db: DbOrTx, workspaceId: string, from: Date) {
  const accrual = accrueMonth(
    await listMonthUsage(db, workspaceId, from),
    from,
    startOfNextMonthUtc(from),
  );
  await db
    .insert(BillingPeriod)
    .values({
      workspaceId,
      month: monthKey(from),
      status: accrual.totalCents > 0 ? "pending" : "empty",
      totalCents: accrual.totalCents,
      lines: accrual.lines.filter((line) => line.cents > 0),
    })
    .onConflictDoNothing({
      target: [BillingPeriod.workspaceId, BillingPeriod.month],
    });
}

async function closeLastMonth(db: DbOrTx, now: Date) {
  const from = startOfPreviousMonthUtc(now);
  const used = await db
    .selectDistinct({ workspaceId: UsageInterval.workspaceId })
    .from(UsageInterval)
    .leftJoin(
      BillingPeriod,
      and(
        eq(BillingPeriod.workspaceId, UsageInterval.workspaceId),
        eq(BillingPeriod.month, monthKey(from)),
      ),
    )
    .where(
      and(
        lt(UsageInterval.startedAt, startOfNextMonthUtc(from)),
        or(isNull(UsageInterval.endedAt), gt(UsageInterval.endedAt, from)),
        isNull(BillingPeriod.id),
      ),
    );
  const accounts = await readAccountBilling(
    used.map(({ workspaceId }) => workspaceId),
  );
  for (const { workspaceId } of used) {
    const card = accounts.get(workspaceId)?.cardStatus ?? "none";
    if (card !== "none") await closeMonth(db, workspaceId, from);
  }
}

export async function reportFinishedMonths(
  db: DbOrTx,
  report: (charge: BillingCharge) => Promise<void>,
  now = new Date(),
) {
  await closeLastMonth(db, now);
  const waiting = await db
    .select({
      id: BillingPeriod.id,
      workspaceId: BillingPeriod.workspaceId,
      month: BillingPeriod.month,
      lines: BillingPeriod.lines,
    })
    .from(BillingPeriod)
    .where(eq(BillingPeriod.status, "pending"));
  for (const period of waiting) {
    try {
      await report({
        workspaceId: period.workspaceId,
        key: `period:${period.id}`,
        month: period.month,
        lines: period.lines.map((line) => ({
          description: line.label,
          netCents: line.cents,
        })),
      });
      await db
        .update(BillingPeriod)
        .set({ status: "reported" })
        .where(eq(BillingPeriod.id, period.id));
    } catch (error) {
      console.error(
        `Reporting ${period.month} of workspace ${period.workspaceId} to Soroi Account failed`,
        error,
      );
    }
  }
}
