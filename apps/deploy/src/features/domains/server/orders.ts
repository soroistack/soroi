import type { AuditActor } from "~/features/audit/server/service";
import type { ChargeGateway } from "~/features/billing/server/service";
import type { OrderStatus } from "~/features/domains/domains";
import type { DomainDeps } from "~/features/domains/server/domain-deps";
import type { DbOrTx } from "~/platform/db";
import { and, eq, inArray } from "drizzle-orm";
import { recordEvent } from "~/features/audit/server/service";
import { canMoveOrder } from "~/features/domains/domains";
import { DomainOrder } from "~/features/domains/server/schema";

export type OrderRow = typeof DomainOrder.$inferSelect;
type NewOrder = typeof DomainOrder.$inferInsert;

// The order for this key: the existing one, or a new "quoted" one. Parallel callers get the same row.
export async function claimOrder(db: DbOrTx, values: NewOrder) {
  await db.insert(DomainOrder).values(values).onConflictDoNothing({
    target: DomainOrder.orderKey,
  });
  const [row] = await db
    .select()
    .from(DomainOrder)
    .where(eq(DomainOrder.orderKey, values.orderKey));
  if (!row) throw new Error(`Domain order ${values.orderKey} disappeared.`);
  return row;
}

export async function findOrder(db: DbOrTx, orderKey: string) {
  const [row] = await db
    .select()
    .from(DomainOrder)
    .where(eq(DomainOrder.orderKey, orderKey));
  return row ?? null;
}

export async function loadOrder(db: DbOrTx, orderId: string) {
  const [row] = await db
    .select()
    .from(DomainOrder)
    .where(eq(DomainOrder.id, orderId));
  if (!row) throw new Error(`Domain order ${orderId} disappeared.`);
  return row;
}

// Moves the order along the state machine. The update only applies while the row is still in
// the status the caller read, so two runs cannot both move it.
export async function moveOrder(
  db: DbOrTx,
  order: Pick<OrderRow, "id" | "status">,
  to: OrderStatus,
  patch: Partial<NewOrder> = {},
) {
  if (!canMoveOrder(order.status, to)) {
    throw new Error(
      `A domain order cannot move from ${order.status} to ${to}.`,
    );
  }
  const [row] = await db
    .update(DomainOrder)
    .set({ ...patch, status: to })
    .where(
      and(
        eq(DomainOrder.id, order.id),
        inArray(DomainOrder.status, [order.status]),
      ),
    )
    .returning();
  if (!row) {
    throw new Error(
      `Domain order ${order.id} changed while Orbit moved it to ${to}.`,
    );
  }
  return row;
}

// Changes fields that are not the status.
export async function updateOrder(
  db: DbOrTx,
  orderId: string,
  patch: Omit<Partial<NewOrder>, "status">,
) {
  const [row] = await db
    .update(DomainOrder)
    .set(patch)
    .where(eq(DomainOrder.id, orderId))
    .returning();
  if (!row) throw new Error(`Domain order ${orderId} disappeared.`);
  return row;
}

export function orderSubject(
  order: Pick<OrderRow, "registrationId" | "domain">,
) {
  return {
    type: "domain" as const,
    id: order.registrationId,
    label: order.domain,
  };
}

// Gives the money back after a failed registration or renewal. A failed refund leaves the order
// in refund_failed and alerts operators, who refund by hand.
export async function refundOrder(
  db: DbOrTx,
  charges: ChargeGateway,
  order: OrderRow,
  input: { reason: string; actor: AuditActor },
  deps: Pick<DomainDeps, "config" | "sendEmail">,
) {
  const event = {
    workspaceId: order.workspaceId,
    actor: input.actor,
    subject: orderSubject(order),
    details: {
      orderId: order.id,
      amountCents: order.amountCents,
      reason: input.reason,
    },
  };
  if (!order.paymentIntentId) {
    throw new Error(`Domain order ${order.id} has no payment to refund.`);
  }
  try {
    const refund = await charges.refundCharge({
      paymentIntentId: order.paymentIntentId,
      idempotencyKey: `orbit-domain-refund-${order.id}`,
      metadata: { orderId: order.id, workspaceId: order.workspaceId },
    });
    const refunded = await moveOrder(db, order, "failed_refunded", {
      refundId: refund.id,
      failureReason: input.reason,
      completedAt: new Date(),
    });
    await recordEvent(db, { ...event, type: "domain.refunded" });
    return refunded;
  } catch (error) {
    const failed = await moveOrder(db, order, "refund_failed", {
      failureReason: input.reason,
    });
    await recordEvent(db, {
      ...event,
      type: "domain.refund_failed",
      details: {
        ...event.details,
        error: error instanceof Error ? error.message : "unknown",
      },
    });
    await alertOperators(deps, {
      subject: `Orbit: refund failed for ${order.domain}`,
      text: `Orbit could not refund domain order ${order.id} (${order.domain}, ${order.amountCents} cents, PaymentIntent ${order.paymentIntentId}). Refund it in Stripe by hand.\n\nReason for the refund: ${input.reason}`,
    });
    return failed;
  }
}

export async function alertOperators(
  deps: Pick<DomainDeps, "config" | "sendEmail">,
  email: { subject: string; text: string },
) {
  const { operatorEmails } = await deps.config();
  for (const to of operatorEmails) {
    try {
      await deps.sendEmail({ to, ...email });
    } catch (error) {
      console.error(`Operator alert to ${to} failed`, error);
    }
  }
}
