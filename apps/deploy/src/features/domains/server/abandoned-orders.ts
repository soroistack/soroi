import type { DomainDeps } from "~/features/domains/server/domain-deps";
import type { DbOrTx } from "~/platform/db";
import { and, eq, isNotNull, lt, or } from "drizzle-orm";
import {
  recordEvent,
  SYSTEM_AUDIT_ACTOR,
} from "~/features/audit/server/service";
import { requireCharges } from "~/features/domains/server/domain-deps";
import {
  orderSubject,
  refundOrder,
  releaseUnpaidOrder,
} from "~/features/domains/server/orders";
import { DomainOrder } from "~/features/domains/server/schema";
import { getStoredPlan } from "~/features/operations/server/service";

// The browser pays right before it confirms, so an hour leaves room for a slow execute.
const GRACE_MS = 60 * 60 * 1000;
const LIVE_PLAN_STATUSES = new Set(["pending", "approved", "executing"]);

// The browser pays a plan's invoice before confirm. When the plan then never runs (closed,
// rejected, expired, or failed before the domain step), this refunds the paid invoice and voids
// an open one that waits for 3-D Secure. Runs from the hourly domain job.
export async function settleAbandonedOrders(db: DbOrTx, deps: DomainDeps) {
  const before = new Date(deps.now().getTime() - GRACE_MS);
  const candidates = await db
    .select()
    .from(DomainOrder)
    .where(
      and(
        isNotNull(DomainOrder.planId),
        lt(DomainOrder.updatedAt, before),
        or(
          eq(DomainOrder.status, "charged"),
          and(
            eq(DomainOrder.status, "quoted"),
            isNotNull(DomainOrder.invoiceId),
          ),
        ),
      ),
    );
  if (candidates.length === 0) return [];
  const charges = await requireCharges(deps);
  const settled: { domain: string; status: string }[] = [];
  for (const order of candidates) {
    if (!order.planId) continue;
    const plan = await getStoredPlan(db, {
      planId: order.planId,
      workspaceId: order.workspaceId,
    });
    if (plan && LIVE_PLAN_STATUSES.has(plan.status)) continue;
    const reason = `The plan was ${plan?.status ?? "removed"} before Soroi Deploy could use the payment.`;
    try {
      const result =
        order.status === "charged"
          ? await refundOrder(
              db,
              charges,
              order,
              { reason, actor: SYSTEM_AUDIT_ACTOR },
              deps,
            )
          : await releaseUnpaidOrder(
              db,
              charges,
              order,
              { reason, actor: SYSTEM_AUDIT_ACTOR },
              deps,
            );
      // Stripe did not answer: the next run tries again.
      if (!result || result.status === order.status) continue;
      await recordEvent(db, {
        workspaceId: order.workspaceId,
        actor: SYSTEM_AUDIT_ACTOR,
        type: "domain.order_abandoned",
        subject: orderSubject(order),
        details: { orderId: order.id, planStatus: plan?.status ?? null },
      });
      settled.push({ domain: order.domain, status: result.status });
    } catch (error) {
      console.error(`Settling domain order ${order.id} failed`, error);
    }
  }
  return settled;
}
