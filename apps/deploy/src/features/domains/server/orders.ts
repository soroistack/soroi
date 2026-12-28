import type { AuditActor } from "~/features/audit/server/service";
import type { ChargeGateway } from "~/features/billing/server/service";
import type { OrderStatus } from "~/features/domains/domains";
import type { DomainDeps } from "~/features/domains/server/domain-deps";
import type { DeployEmail } from "~/features/email/server/send-email";
import type { DbOrTx } from "~/platform/db";
import { and, eq, inArray } from "drizzle-orm";
import { recordEvent } from "~/features/audit/server/service";
import { canMoveOrder, invoiceLine } from "~/features/domains/domains";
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
      `Domain order ${order.id} changed while Soroi Deploy moved it to ${to}.`,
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

// Gives the money back after a failed registration, renewal or transfer: a credit note on the
// order's invoice, which refunds the card and cancels the VAT. A failed refund leaves the order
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
  if (!order.invoiceId) {
    throw new Error(`Domain order ${order.id} has no invoice to refund.`);
  }
  const to =
    order.kind === "transfer" && order.status === "transfer_pending"
      ? "transfer_failed_refunded"
      : "failed_refunded";
  try {
    // Billing reads the env. The operations registry imports this module, so it loads on use.
    const { refundOneOffInvoice } =
      await import("~/features/billing/server/service");
    const credited = await refundOneOffInvoice(db, charges, {
      invoiceId: order.invoiceId,
      idempotencyKey: `dokkr-domain-refund-${order.id}`,
      metadata: { orderId: order.id, workspaceId: order.workspaceId },
    });
    const refunded = await moveOrder(db, order, to, {
      creditNoteId: credited.creditNoteId,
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
      subject: `Soroi Deploy: refund failed for ${order.domain}`,
      title: `Refund failed for ${order.domain}`,
      mark: order.domain,
      body: [
        "Create a credit note with a refund for the invoice in Stripe by hand.",
        {
          facts: [
            ["Order", order.id],
            ["Invoice", order.invoiceId],
            ["Amount", `${order.amountCents} cents excl. VAT`],
            ["Reason for the refund", input.reason],
          ],
        },
      ],
    });
    return failed;
  }
}

// Lets go of an order that will not be paid: voids its open invoice and cancels it. An invoice
// that got paid in the meantime (3-D Secure finished late) is refunded instead.
export async function releaseUnpaidOrder(
  db: DbOrTx,
  charges: ChargeGateway,
  order: OrderRow | null,
  input: { reason: string; actor: AuditActor },
  deps: Pick<DomainDeps, "config" | "sendEmail">,
) {
  if (order?.status !== "quoted") return order;
  if (order.invoiceId) {
    const { voidOneOffInvoice } =
      await import("~/features/billing/server/service");
    let invoice;
    try {
      invoice = await voidOneOffInvoice(db, charges, {
        workspaceId: order.workspaceId,
        invoiceId: order.invoiceId,
        description: invoiceLine(order),
      });
    } catch (error) {
      // The order stays quoted, so settleAbandonedOrders tries again later.
      console.warn(
        `Soroi Deploy could not void invoice ${order.invoiceId}`,
        error,
      );
      return order;
    }
    if (invoice.status === "succeeded") {
      const paid = await moveOrder(db, order, "charged", {
        chargedAt: new Date(),
      });
      return refundOrder(db, charges, paid, input, deps);
    }
  }
  return moveOrder(db, order, "canceled", { failureReason: input.reason });
}

export async function alertOperators(
  deps: Pick<DomainDeps, "config" | "sendEmail">,
  email: DeployEmail,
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
