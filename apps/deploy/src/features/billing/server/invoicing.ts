import type { StripeGateway } from "~/features/billing/server/stripe";
import type { DbOrTx } from "~/platform/db";
import { and, desc, eq, gt, isNull, lt, or } from "drizzle-orm";
import { BILLING_CURRENCY } from "~/features/billing/billing";
import {
  accrueMonth,
  monthKey,
  monthStartOfKey,
  startOfNextMonthUtc,
  startOfPreviousMonthUtc,
} from "~/features/billing/server/accrual";
import { listMonthUsage } from "~/features/billing/server/ledger";
import {
  BillingPeriod,
  UsageInterval,
  WorkspaceBilling,
} from "~/features/billing/server/schema";

const monthName = new Intl.DateTimeFormat("en-GB", {
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});

const billingPeriodColumns = {
  id: BillingPeriod.id,
  workspaceId: BillingPeriod.workspaceId,
  month: BillingPeriod.month,
  status: BillingPeriod.status,
  totalCents: BillingPeriod.totalCents,
  lines: BillingPeriod.lines,
  stripeInvoiceId: BillingPeriod.stripeInvoiceId,
  hostedInvoiceUrl: BillingPeriod.hostedInvoiceUrl,
  paidAt: BillingPeriod.paidAt,
  createdAt: BillingPeriod.createdAt,
};

// Claims the month for the workspace. A second run finds the row and does not invoice again.
async function claimPeriod(db: DbOrTx, workspaceId: string, month: string) {
  const from = monthStartOfKey(month);
  const accrual = accrueMonth(
    await listMonthUsage(db, workspaceId, from),
    from,
    startOfNextMonthUtc(from),
  );
  const lines = accrual.lines.filter((line) => line.cents > 0);
  const [inserted] = await db
    .insert(BillingPeriod)
    .values({
      workspaceId,
      month,
      status: accrual.totalCents > 0 ? "pending" : "empty",
      totalCents: accrual.totalCents,
      lines,
    })
    .onConflictDoNothing({
      target: [BillingPeriod.workspaceId, BillingPeriod.month],
    })
    .returning(billingPeriodColumns);
  if (inserted) return inserted;
  const [existing] = await db
    .select(billingPeriodColumns)
    .from(BillingPeriod)
    .where(
      and(
        eq(BillingPeriod.workspaceId, workspaceId),
        eq(BillingPeriod.month, month),
      ),
    );
  if (!existing) throw new Error("Billing period vanished after a conflict.");
  return existing;
}

// Invoices one workspace for one finished month. Safe to run again: it continues a "pending" period
// with the same Stripe idempotency keys and skips every other status.
export async function invoiceWorkspaceMonth(
  db: DbOrTx,
  gateway: StripeGateway,
  input: { workspaceId: string; month: string; customerId: string },
) {
  const period = await claimPeriod(db, input.workspaceId, input.month);
  if (period.status !== "pending") {
    return { invoiced: false as const, period };
  }
  const invoice = await gateway.createInvoice({
    customerId: input.customerId,
    currency: BILLING_CURRENCY,
    description: `Soroi Deploy usage in ${monthName.format(monthStartOfKey(input.month))}. Prices exclude VAT.`,
    lines: period.lines.map((line) => ({
      description: line.label,
      amountCents: line.cents,
    })),
    metadata: {
      workspaceId: input.workspaceId,
      month: input.month,
      billingPeriodId: period.id,
    },
    idempotencyKey: `dokkr-period-${period.id}`,
  });
  const [updated] = await db
    .update(BillingPeriod)
    .set({
      stripeInvoiceId: invoice.id,
      hostedInvoiceUrl: invoice.hostedInvoiceUrl,
      status: invoice.status === "paid" ? "paid" : "open",
      paidAt: invoice.status === "paid" ? new Date() : null,
    })
    .where(
      and(eq(BillingPeriod.id, period.id), eq(BillingPeriod.status, "pending")),
    )
    .returning(billingPeriodColumns);
  return { invoiced: true as const, period: updated ?? period };
}

// Invoices the previous calendar month for every workspace that used something in it and has a Stripe customer.
export async function runMonthlyInvoicing(
  db: DbOrTx,
  gateway: StripeGateway,
  now = new Date(),
) {
  const from = startOfPreviousMonthUtc(now);
  const until = startOfNextMonthUtc(from);
  const month = monthKey(from);
  const candidates = await db
    .selectDistinct({
      workspaceId: UsageInterval.workspaceId,
      customerId: WorkspaceBilling.stripeCustomerId,
    })
    .from(UsageInterval)
    .leftJoin(
      WorkspaceBilling,
      eq(WorkspaceBilling.workspaceId, UsageInterval.workspaceId),
    )
    .leftJoin(
      BillingPeriod,
      and(
        eq(BillingPeriod.workspaceId, UsageInterval.workspaceId),
        eq(BillingPeriod.month, month),
      ),
    )
    .where(
      and(
        lt(UsageInterval.startedAt, until),
        or(isNull(UsageInterval.endedAt), gt(UsageInterval.endedAt, from)),
        or(isNull(BillingPeriod.id), eq(BillingPeriod.status, "pending")),
      ),
    );
  const results = [];
  for (const candidate of candidates) {
    if (!candidate.customerId) {
      console.warn(
        `Workspace ${candidate.workspaceId} used resources in ${month} but has no Stripe customer.`,
      );
      continue;
    }
    try {
      results.push(
        await invoiceWorkspaceMonth(db, gateway, {
          workspaceId: candidate.workspaceId,
          month,
          customerId: candidate.customerId,
        }),
      );
    } catch (error) {
      console.error(
        `Invoicing workspace ${candidate.workspaceId} for ${month} failed`,
        error,
      );
    }
  }
  return results;
}

export function listBillingPeriods(db: DbOrTx, workspaceId: string) {
  return db
    .select(billingPeriodColumns)
    .from(BillingPeriod)
    .where(eq(BillingPeriod.workspaceId, workspaceId))
    .orderBy(desc(BillingPeriod.month))
    .limit(36);
}

export async function hasPaidInvoice(db: DbOrTx, workspaceId: string) {
  const [row] = await db
    .select({ id: BillingPeriod.id })
    .from(BillingPeriod)
    .where(
      and(
        eq(BillingPeriod.workspaceId, workspaceId),
        eq(BillingPeriod.status, "paid"),
      ),
    )
    .limit(1);
  return Boolean(row);
}

export async function findBillingPeriod(
  db: DbOrTx,
  input: { stripeInvoiceId: string; billingPeriodId: string | null },
) {
  const [row] = await db
    .select(billingPeriodColumns)
    .from(BillingPeriod)
    .where(
      input.billingPeriodId
        ? or(
            eq(BillingPeriod.stripeInvoiceId, input.stripeInvoiceId),
            eq(BillingPeriod.id, input.billingPeriodId),
          )
        : eq(BillingPeriod.stripeInvoiceId, input.stripeInvoiceId),
    );
  return row ?? null;
}

export async function updateBillingPeriod(
  db: DbOrTx,
  id: string,
  changes: Partial<
    Pick<
      typeof BillingPeriod.$inferInsert,
      "status" | "stripeInvoiceId" | "hostedInvoiceUrl" | "paidAt"
    >
  >,
) {
  await db.update(BillingPeriod).set(changes).where(eq(BillingPeriod.id, id));
}
