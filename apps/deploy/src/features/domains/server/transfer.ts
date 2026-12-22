import type { AuditActor } from "~/features/audit/server/service";
import type { DomainDeps } from "~/features/domains/server/domain-deps";
import type { OrderRow } from "~/features/domains/server/orders";
import type { ExecuteContext } from "~/features/operations/server/define-operation";
import type { DbOrTx } from "~/platform/db";
import type { TransferStatus } from "~/providers/registrar/capabilities";
import { and, eq } from "drizzle-orm";
import {
  recordEvent,
  SYSTEM_AUDIT_ACTOR,
} from "~/features/audit/server/service";
import { DEFAULT_ZONE_TTL } from "~/features/dns/dns";
import {
  createHostedZone,
  findWorkspaceZone,
} from "~/features/dns/server/service";
import { takeAuthCode } from "~/features/domains/server/auth-code-stash";
import {
  requireCharges,
  requireRegistrar,
} from "~/features/domains/server/domain-deps";
import {
  alertOperators,
  claimOrder,
  findOrder,
  moveOrder,
  orderSubject,
  refundOrder,
  releaseUnpaidOrder,
  updateOrder,
} from "~/features/domains/server/orders";
import {
  approvedOneOff,
  auditActorFor,
  failed,
  payOrder,
  quoteRenewalCents,
  registrarNameservers,
  setRegistrationNameservers,
} from "~/features/domains/server/purchase";
import { emailManagers } from "~/features/domains/server/renewals";
import {
  DomainOrder,
  DomainRegistration,
} from "~/features/domains/server/schema";
import {
  checkDomainSpendCap,
  quoteTransfer,
  requireContactFor,
  toRegistrantContact,
} from "~/features/domains/server/service";
import { tldOf } from "~/providers/registrar/capabilities";

const DAY_MS = 24 * 60 * 60 * 1000;
const YEAR_MS = 365 * DAY_MS;
// gTLD transfers finish within 5 to 7 days. A transfer pending longer needs a person to look at it.
export const TRANSFER_STUCK_AFTER_MS = 10 * DAY_MS;

const FINAL_FAILURES = new Set([
  "failed_refunded",
  "transfer_failed_refunded",
  "refund_failed",
  "payment_failed",
  "canceled",
]);

export const MISSING_AUTH_CODE =
  "Soroi Deploy needs the domain's auth code to start the transfer. Start the transfer again on the Domains page in Soroi Deploy and enter the code there.";

export function transferOrderKey(planId: string, domain: string) {
  return `transfer:${planId}:${domain}`;
}

async function transferResult(db: DbOrTx, order: OrderRow) {
  const zone = await findWorkspaceZone(db, order.workspaceId, order.domain);
  return {
    orderId: order.id,
    name: order.domain,
    status: order.status,
    // Add DNS records here before the transfer completes. Dokkr then points the domain at it.
    zoneId: zone?.id ?? null,
    registrationId: order.registrationId,
  };
}

// Starts a transfer: charge, DNS zone, then the transfer at the routed registrar. The auth code
// comes only from the in-request stash. The transfer then takes days; pollTransfers finishes it.
export async function executeTransfer(
  ctx: ExecuteContext,
  input: { domain: string },
  deps: DomainDeps,
) {
  const { db, workspace } = ctx;
  const { domain } = input;
  // Taken first, so the code never outlives this request.
  const authCode = takeAuthCode(ctx.planId);
  const actor = auditActorFor(ctx.actor);
  const approved = approvedOneOff(ctx.draft, "domain.transfer_in", domain);
  if (approved === null) {
    throw new Error(`Plan ${ctx.planId} has no approved price for ${domain}.`);
  }
  const charges = await requireCharges(deps);
  const orderKey = transferOrderKey(ctx.planId, domain);
  let order = await findOrder(db, orderKey);
  if (order?.status === "transfer_pending" || order?.status === "active") {
    return transferResult(db, order);
  }
  if (order && FINAL_FAILURES.has(order.status)) {
    throw failed(
      order.failureReason ?? "This transfer already failed. Plan it again.",
    );
  }

  const refund = async (reason: string) => {
    if (!order) return;
    await refundOrder(db, charges, order, { reason, actor }, deps);
    await recordEvent(db, {
      workspaceId: workspace.id,
      actor,
      type: "domain.transfer_failed",
      subject: orderSubject(order),
      details: { orderId: order.id, reason },
    });
  };

  if (!authCode) {
    if (order?.status === "charged") {
      await refund(MISSING_AUTH_CODE);
      throw failed(`${MISSING_AUTH_CODE} Your card was refunded.`);
    }
    await releaseUnpaidOrder(
      db,
      charges,
      order,
      { reason: MISSING_AUTH_CODE, actor },
      deps,
    );
    throw failed(MISSING_AUTH_CODE);
  }

  // An order paid in the browser is already charged at the price the person saw.
  if (!order || order.status === "quoted") {
    let quote;
    try {
      quote = await quoteTransfer(db, workspace.id, domain, deps);
      if (quote.priceCents > approved) {
        throw failed(
          `The transfer price of ${domain} went up to €${(quote.priceCents / 100).toFixed(2)}. Nothing was charged. Plan the transfer again.`,
        );
      }
      await requireContactFor(db, workspace.id, quote.tld);
      const cap = await checkDomainSpendCap(
        db,
        {
          workspaceId: workspace.id,
          amountCents: approved,
          now: deps.now(),
          exceptOrderKey: orderKey,
        },
        deps,
      );
      if (!cap.ok) throw failed(cap.reason);
    } catch (error) {
      await releaseUnpaidOrder(
        db,
        charges,
        order,
        {
          reason:
            error instanceof Error ? error.message : "The transfer stopped.",
          actor,
        },
        deps,
      );
      throw error;
    }
    order = await claimOrder(db, {
      workspaceId: workspace.id,
      orderKey,
      planId: ctx.planId,
      kind: "transfer",
      domain,
      registrar: quote.registrar,
      amountCents: approved,
      registrarCost: quote.registrarCost,
    });
    if (order.status === "quoted") {
      order = await updateOrder(db, order.id, {
        registrarCost: quote.registrarCost,
        registrar: quote.registrar,
      });
      const paid = await payOrder(db, charges, order, {
        session: "off_session",
        idempotencyKey: `dokkr-domain-${order.id}`,
        actor,
      });
      if (!paid.ok) throw failed(`${paid.message} Nothing was charged.`);
      order = paid.order;
    }
  }

  if (order.status === "charged") {
    // The zone comes first, so the person can copy their records before the domain moves.
    try {
      const existing = await findWorkspaceZone(db, workspace.id, domain);
      if (!existing) {
        await createHostedZone(
          ctx,
          { name: domain, ttl: DEFAULT_ZONE_TTL },
          deps.cloud,
        );
      }
    } catch (error) {
      const reason = `Soroi Deploy could not create the DNS zone: ${error instanceof Error ? error.message : "unknown error"}`;
      await refund(reason);
      throw failed(`${reason} Your card was refunded.`, error);
    }
    order = await moveOrder(db, order, "registering");
  }
  if (order.status !== "registering") {
    throw new Error(`Transfer order ${order.id} is ${order.status}.`);
  }

  let request;
  let registrar;
  try {
    registrar = requireRegistrar(await deps.registrars(), order.registrar);
    const contact = await requireContactFor(db, workspace.id, tldOf(domain));
    request = {
      domain,
      authCode,
      cost: order.registrarCost,
      contact: toRegistrantContact(contact),
      idempotencyKey: `dokkr-domain-${order.id}`,
    };
  } catch (error) {
    const reason =
      error instanceof Error ? error.message : "The transfer stopped.";
    await refund(reason);
    throw failed(`${reason} Your card was refunded.`, error);
  }
  let result: Awaited<ReturnType<typeof registrar.transferIn>>;
  try {
    result = await registrar.transferIn(request);
  } catch {
    // The outcome is unknown. The same idempotency key returns the first answer, or tries again.
    try {
      result = await registrar.transferIn(request);
    } catch (again) {
      const reason = `The registrar did not answer: ${again instanceof Error ? again.message : "unknown error"}`;
      await refund(reason);
      await alertOperators(deps, {
        subject: `Soroi Deploy: check the transfer of ${domain} at ${order.registrar}`,
        title: `Check the transfer of ${domain} at ${order.registrar}`,
        mark: domain,
        body: [
          `Starting the transfer of ${domain} (order ${order.id}) failed twice without a clear answer. Soroi Deploy refunded the card. Check that ${order.registrar} did not start it anyway, and cancel it there if it did.`,
        ],
      });
      throw failed(`${reason} Your card was refunded.`, again);
    }
  }
  if (!result.ok) {
    await refund(result.message);
    if (result.reason === "insufficient_funds") {
      await alertOperators(deps, {
        subject: `Soroi Deploy: ${order.registrar} balance too low`,
        title: `${order.registrar} balance too low`,
        mark: order.registrar,
        body: [
          `Transferring ${domain} failed because the ${order.registrar} balance is too low. Top it up.`,
        ],
      });
      throw failed(
        `Soroi Deploy could not start the transfer of ${domain} right now. Your card was refunded. Try again later.`,
      );
    }
    throw failed(
      `The registrar refused the transfer of ${domain}: ${result.message} Check that the domain is unlocked at your current registrar and that the auth code is right. Your card was refunded.`,
    );
  }

  order = await moveOrder(db, order, "transfer_pending", {
    registrarTransferId: result.transferId,
  });
  await recordEvent(db, {
    workspaceId: workspace.id,
    actor,
    type: "domain.transfer_started",
    subject: orderSubject(order),
    details: {
      orderId: order.id,
      registrar: order.registrar,
      amountCents: order.amountCents,
    },
  });
  return transferResult(db, order);
}

// The registrar has the domain: record the registration, keep the registrar's own auto-renew
// off and point the domain at its Dokkr zone.
async function completeTransfer(
  db: DbOrTx,
  order: OrderRow,
  status: Extract<TransferStatus, { state: "completed" }>,
  deps: DomainDeps,
  actor: AuditActor,
) {
  const now = deps.now();
  const zone = await findWorkspaceZone(db, order.workspaceId, order.domain);
  const [registration] = await db
    .insert(DomainRegistration)
    .values({
      workspaceId: order.workspaceId,
      name: order.domain,
      tld: tldOf(order.domain),
      registrar: order.registrar,
      zoneResourceId: zone?.id ?? null,
      // A transfer adds a year. Without the registrar's date, a year from now is the safe guess.
      expiresAt: status.expiresAt ?? new Date(now.getTime() + YEAR_MS),
      autoRenew: true,
      renewalCents:
        (await quoteRenewalCents(db, order, deps)) ?? order.amountCents,
    })
    .onConflictDoUpdate({
      target: DomainRegistration.name,
      set: { zoneResourceId: zone?.id ?? null },
    })
    .returning();
  if (!registration)
    throw new Error("Domain registration insert returned no row.");

  const warnings: string[] = [];
  try {
    const registrar = requireRegistrar(
      await deps.registrars(),
      order.registrar,
    );
    await registrar.setRegistrarAutoRenew(order.domain, false);
  } catch (error) {
    warnings.push(
      `Turning off the registrar's own auto-renew failed: ${error instanceof Error ? error.message : "unknown"}`,
    );
  }
  // Without a zone, Hetzner's nameservers would answer nothing. The domain keeps its old ones.
  const nameserversSet = zone
    ? await setRegistrationNameservers(
        db,
        registration,
        registrarNameservers(zone.nameservers),
        deps,
        actor,
      )
    : false;

  const done = await moveOrder(db, order, "active", {
    registrationId: registration.id,
    completedAt: new Date(),
  });
  await recordEvent(db, {
    workspaceId: order.workspaceId,
    actor,
    type: "domain.transferred",
    subject: { type: "domain", id: registration.id, label: order.domain },
    details: {
      orderId: order.id,
      registrar: order.registrar,
      expiresAt: registration.expiresAt.toISOString(),
      nameserversSet,
      ...(warnings.length > 0 ? { warnings } : {}),
    },
  });
  const { baseUrl } = await deps.config();
  await emailManagers(
    db,
    order.workspaceId,
    {
      subject: `${order.domain} is now in Soroi Deploy`,
      mark: order.domain,
      body: [
        nameserversSet
          ? "Soroi Deploy pointed it at Soroi Deploy's nameservers. Your DNS records in Soroi Deploy now answer for it."
          : "Soroi Deploy could not point it at Soroi Deploy's nameservers yet and tries again within the hour.",
        "It renews every year while auto-renew is on.",
        {
          button: "Open the domain",
          url: zone ? `${baseUrl}/domains/${zone.id}` : `${baseUrl}/domains`,
        },
      ],
    },
    deps,
  );
  return done;
}

async function failTransfer(
  db: DbOrTx,
  order: OrderRow,
  message: string,
  deps: DomainDeps,
  actor: AuditActor,
) {
  const charges = await requireCharges(deps);
  const refunded = await refundOrder(
    db,
    charges,
    order,
    { reason: message, actor },
    deps,
  );
  await recordEvent(db, {
    workspaceId: order.workspaceId,
    actor,
    type: "domain.transfer_failed",
    subject: orderSubject(order),
    details: { orderId: order.id, reason: message },
  });
  await emailManagers(
    db,
    order.workspaceId,
    {
      subject: `The transfer of ${order.domain} did not go through`,
      mark: order.domain,
      body: [
        `The transfer to Soroi Deploy failed: ${message}`,
        refunded.status === "refund_failed"
          ? "Soroi Deploy refunds your payment by hand. You get an email when it is done."
          : "Soroi Deploy refunded your payment.",
        "The domain stays at your current registrar. Check that it is unlocked and that the auth code is right, then start the transfer again.",
      ],
    },
    deps,
  );
  return refunded;
}

// Applies one answer from the registrar to a pending transfer.
async function settleTransfer(
  db: DbOrTx,
  order: OrderRow,
  status: TransferStatus,
  deps: DomainDeps,
  actor: AuditActor,
) {
  switch (status.state) {
    case "pending":
      return updateOrder(db, order.id, { transferCheckedAt: deps.now() });
    case "completed":
      return completeTransfer(db, order, status, deps, actor);
    case "failed":
      return failTransfer(db, order, status.message, deps, actor);
  }
}

// Asks the registrars about every pending transfer. Runs from the transfers job.
export async function pollTransfers(db: DbOrTx, deps: DomainDeps) {
  const pending = await db
    .select()
    .from(DomainOrder)
    .where(eq(DomainOrder.status, "transfer_pending"));
  const registrars = await deps.registrars();
  const outcomes: {
    domain: string;
    state: TransferStatus["state"] | "error";
  }[] = [];
  for (const order of pending) {
    let state: TransferStatus["state"] | "error";
    try {
      const registrar = requireRegistrar(registrars, order.registrar);
      const status = await registrar.getTransferStatus(
        order.domain,
        order.registrarTransferId,
      );
      await settleTransfer(db, order, status, deps, SYSTEM_AUDIT_ACTOR);
      state = status.state;
    } catch (error) {
      console.error(`Checking the transfer of ${order.domain} failed`, error);
      state = "error";
    }
    if (state === "pending" || state === "error") {
      await alertIfStuck(db, order, state, deps);
    }
    outcomes.push({ domain: order.domain, state });
  }
  return outcomes;
}

// Tells operators once when a transfer stays pending too long. The customer already paid,
// so someone must check it at the registrar and finish or cancel it.
async function alertIfStuck(
  db: DbOrTx,
  order: OrderRow,
  state: "pending" | "error",
  deps: DomainDeps,
) {
  const now = deps.now();
  const startedAt = order.chargedAt ?? order.createdAt;
  if (
    order.transferStuckAlertedAt ||
    now.getTime() - startedAt.getTime() < TRANSFER_STUCK_AFTER_MS
  ) {
    return;
  }
  const days = Math.floor((now.getTime() - startedAt.getTime()) / DAY_MS);
  await updateOrder(db, order.id, { transferStuckAlertedAt: now });
  await alertOperators(deps, {
    subject: `Soroi Deploy: the transfer of ${order.domain} is stuck`,
    title: `The transfer of ${order.domain} is stuck`,
    mark: order.domain,
    body: [
      `The transfer of ${order.domain} (order ${order.id}) at ${order.registrar} is pending after ${days} days.`,
      state === "error"
        ? "Soroi Deploy cannot read its status from the registrar."
        : "The registrar still reports it as pending.",
      "Check it at the registrar. If it cannot complete, cancel it there and refund the invoice with a credit note in the Stripe Dashboard.",
    ],
  });
  await recordEvent(db, {
    workspaceId: order.workspaceId,
    actor: SYSTEM_AUDIT_ACTOR,
    type: "domain.transfer_stuck",
    subject: orderSubject(order),
    details: { orderId: order.id, registrar: order.registrar, days, state },
  });
}

// The registrar reported the transfer complete (Porkbun webhook). Null when no transfer waits.
export async function completeTransferFromWebhook(
  db: DbOrTx,
  domain: string,
  deps: DomainDeps,
) {
  const [order] = await db
    .select()
    .from(DomainOrder)
    .where(
      and(
        eq(DomainOrder.domain, domain),
        eq(DomainOrder.status, "transfer_pending"),
      ),
    );
  if (!order) return null;
  // The webhook carries no expiry date. The registrar's answer has it.
  const registrar = requireRegistrar(await deps.registrars(), order.registrar);
  let status: TransferStatus;
  try {
    status = await registrar.getTransferStatus(
      order.domain,
      order.registrarTransferId,
    );
  } catch {
    status = { state: "completed", expiresAt: null };
  }
  // The signed webhook wins over a registrar API that has not caught up yet.
  if (status.state !== "completed") {
    status = { state: "completed", expiresAt: null };
  }
  return completeTransfer(db, order, status, deps, SYSTEM_AUDIT_ACTOR);
}
