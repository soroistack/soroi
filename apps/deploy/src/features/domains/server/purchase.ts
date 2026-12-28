import type { AuditActor } from "~/features/audit/server/service";
import type { ChargeGateway } from "~/features/billing/server/service";
import type { DomainDeps } from "~/features/domains/server/domain-deps";
import type { OrderRow } from "~/features/domains/server/orders";
import type { Actor } from "~/features/operations/operations";
import type {
  ExecuteContext,
  PlanDraft,
} from "~/features/operations/server/define-operation";
import type { DbOrTx } from "~/platform/db";
import { TRPCError } from "@trpc/server";
import { eq } from "drizzle-orm";
import { recordEvent } from "~/features/audit/server/service";
import { DEFAULT_ZONE_TTL } from "~/features/dns/dns";
import {
  createHostedZone,
  findWorkspaceZone,
} from "~/features/dns/server/service";
import { invoiceLine, isGenericTld } from "~/features/domains/domains";
import {
  requireCharges,
  requireRegistrar,
} from "~/features/domains/server/domain-deps";
import {
  alertOperators,
  claimOrder,
  findOrder,
  moveOrder,
  updateOrder,
  orderSubject,
  refundOrder,
  releaseUnpaidOrder,
} from "~/features/domains/server/orders";
import { DomainRegistration } from "~/features/domains/server/schema";
import { sellingCents } from "~/features/domains/server/selling-price";
import {
  checkDomainSpendCap,
  loadPricing,
  quoteDomain,
  requireContactFor,
  toRegistrantContact,
} from "~/features/domains/server/service";
import { tldOf } from "~/providers/registrar/capabilities";

const YEAR_MS = 365 * 24 * 60 * 60 * 1000;

// Used when a zone reports no nameservers yet. Hetzner DNS always serves zones from these.
export const HETZNER_NAMESERVERS = [
  "hydrogen.ns.hetzner.com",
  "oxygen.ns.hetzner.com",
  "helium.ns.hetzner.de",
];

const FINAL_FAILURES = new Set([
  "failed_refunded",
  "transfer_failed_refunded",
  "refund_failed",
  "payment_failed",
  "canceled",
]);

export function purchaseOrderKey(planId: string, domain: string) {
  return `purchase:${planId}:${domain}`;
}

// The one-off amount the person approved for this step of the plan, by its subject label.
export function approvedOneOff(
  draft: PlanDraft | undefined,
  operation: string,
  label: string,
) {
  if (!draft) return null;
  if (draft.bundle) {
    const step = draft.bundle.steps.find(
      (entry) => entry.operation === operation && entry.subject.label === label,
    );
    return step?.cost.oneOffCents ?? null;
  }
  return draft.subject.label === label
    ? (draft.cost.oneOffCents ?? null)
    : null;
}

export function auditActorFor(actor: Actor): AuditActor {
  if (actor.type === "system") return { type: "system", id: null, label: null };
  return {
    type: actor.type,
    id: actor.type === "mcp" ? actor.tokenId : actor.userId,
    label: null,
  };
}

export function failed(message: string, cause?: unknown) {
  return new TRPCError({ code: "PRECONDITION_FAILED", message, cause });
}

export type PayOrderOutcome =
  | { ok: true; order: OrderRow }
  | {
      ok: false;
      order: OrderRow;
      message: string;
      // On session only: Stripe.js passes 3-D Secure with it.
      clientSecret: string | null;
    };

// Pays the order with a one-off Stripe invoice (VAT by Stripe Tax). On session, the person can
// still pass 3-D Secure or try another card, so the order stays quoted. Off session (execute,
// renewals) a failed payment voids the invoice and fails the order: nothing is charged.
export async function payOrder(
  db: DbOrTx,
  charges: ChargeGateway,
  order: OrderRow,
  input: {
    session: "on_session" | "off_session";
    idempotencyKey: string;
    actor: AuditActor;
  },
): Promise<PayOrderOutcome> {
  // Billing reads the env. The operations registry imports this module, so it loads on use.
  const { chargeOneOffInvoice } =
    await import("~/features/billing/server/service");
  const charged = await chargeOneOffInvoice(db, charges, {
    workspaceId: order.workspaceId,
    description: invoiceLine(order),
    amountCents: order.amountCents,
    metadata: {
      orderId: order.id,
      domain: order.domain,
      ...(order.planId ? { planId: order.planId } : {}),
    },
    idempotencyKey: input.idempotencyKey,
    invoiceId: order.invoiceId,
    session: input.session,
  });
  const invoicePatch = charged.invoice
    ? {
        invoiceId: charged.invoice.id,
        hostedInvoiceUrl: charged.invoice.hostedInvoiceUrl,
      }
    : {};
  const event = {
    workspaceId: order.workspaceId,
    actor: input.actor,
    subject: orderSubject(order),
    details: {
      orderId: order.id,
      amountCents: order.amountCents,
      kind: order.kind,
    },
  };
  if (charged.ok) {
    const moved = await moveOrder(db, order, "charged", {
      ...invoicePatch,
      chargedAt: new Date(),
    });
    await recordEvent(db, {
      ...event,
      type: "domain.charged",
      details: {
        ...event.details,
        invoiceId: charged.invoice.id,
        taxCents: charged.invoice.taxCents,
        totalCents: charged.invoice.totalCents,
      },
    });
    return { ok: true, order: moved };
  }
  if (input.session === "on_session" && order.status === "quoted") {
    const kept = charged.invoice
      ? await updateOrder(db, order.id, invoicePatch)
      : order;
    return {
      ok: false,
      order: kept,
      message: charged.message,
      clientSecret:
        charged.reason === "needs_authentication"
          ? (charged.invoice?.clientSecret ?? null)
          : null,
    };
  }
  const patch = { failureReason: charged.message, ...invoicePatch };
  const moved =
    order.status === "payment_failed"
      ? await updateOrder(db, order.id, patch)
      : await moveOrder(db, order, "payment_failed", patch);
  await recordEvent(db, {
    ...event,
    type: "domain.charge_failed",
    details: { ...event.details, reason: charged.message },
  });
  return {
    ok: false,
    order: moved,
    message: charged.message,
    clientSecret: null,
  };
}

async function purchaseResult(db: DbOrTx, order: OrderRow) {
  const [registration] = order.registrationId
    ? await db
        .select()
        .from(DomainRegistration)
        .where(eq(DomainRegistration.id, order.registrationId))
    : [];
  if (!registration?.zoneResourceId) {
    throw new Error(`Domain order ${order.id} has no registration.`);
  }
  const zone = await findWorkspaceZone(db, order.workspaceId, order.domain);
  return {
    // The zone ID, so later bundle steps can add records with stepRef("domain", "id").
    id: registration.zoneResourceId,
    name: order.domain,
    nameservers: zone?.nameservers ?? [],
    purchased: true,
    registrationId: registration.id,
    orderId: order.id,
    expiresAt: registration.expiresAt.toISOString(),
    nameserversSet: registration.nameserversSetAt !== null,
    emailVerification: isGenericTld(registration.tld),
  };
}

export function registrarNameservers(zoneNameservers: string[]) {
  const names = zoneNameservers.map((name) => name.replace(/\.$/, ""));
  return names.length > 0 ? names : HETZNER_NAMESERVERS;
}

// Buys a domain for the plan: fresh price check, charge, DNS zone, registration, nameservers.
// Every step is recorded on the order, so a second run continues or returns the first result.
// A failed registration refunds the card.
export async function executePurchase(
  ctx: ExecuteContext,
  input: { domain: string; autoRenew: boolean },
  deps: DomainDeps,
) {
  const { db, workspace } = ctx;
  const { domain } = input;
  const actor = auditActorFor(ctx.actor);
  const approved = approvedOneOff(ctx.draft, "domain.purchase", domain);
  if (approved === null) {
    throw new Error(`Plan ${ctx.planId} has no approved price for ${domain}.`);
  }
  const charges = await requireCharges(deps);
  const orderKey = purchaseOrderKey(ctx.planId, domain);
  let order = await findOrder(db, orderKey);
  if (order?.status === "active") return purchaseResult(db, order);
  if (order && FINAL_FAILURES.has(order.status)) {
    throw failed(
      order.failureReason ?? "This purchase already failed. Plan it again.",
    );
  }

  // An order paid in the browser is already charged at the price the person saw.
  if (!order || order.status === "quoted") {
    const tld = tldOf(domain);
    let quote;
    try {
      quote = await quoteDomain(db, domain, deps);
      if (quote.priceCents > approved) {
        throw failed(
          `The price of ${domain} went up to €${(quote.priceCents / 100).toFixed(2)}. Nothing was charged. Plan the purchase again.`,
        );
      }
      await requireContactFor(db, workspace.id, tld);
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
            error instanceof Error ? error.message : "The purchase stopped.",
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
      kind: "register",
      domain,
      registrar: quote.registrar,
      amountCents: approved,
      registrarCost: quote.registrarCost,
    });
    if (order.status === "quoted") {
      // The registrar wants today's exact cost. The card pays what the person approved.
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

  const refund = async (reason: string) => {
    if (!order) return;
    await refundOrder(db, charges, order, { reason, actor }, deps);
    await recordEvent(db, {
      workspaceId: workspace.id,
      actor,
      type: "domain.registration_failed",
      subject: orderSubject(order),
      details: { orderId: order.id, reason },
    });
  };

  if (order.status === "charged") {
    // The zone comes first: some registries (.ee) check that the nameservers answer.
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
    throw new Error(`Domain order ${order.id} is ${order.status}.`);
  }
  const zone = await findWorkspaceZone(db, workspace.id, domain);
  if (!zone) throw new Error(`The zone of ${domain} disappeared.`);
  const registrar = requireRegistrar(await deps.registrars(), order.registrar);
  const contact = await requireContactFor(db, workspace.id, tldOf(domain));
  const nameservers = registrarNameservers(zone.nameservers);
  const request = {
    domain,
    cost: order.registrarCost,
    contact: toRegistrantContact(contact),
    nameservers,
    idempotencyKey: `dokkr-domain-${order.id}`,
  };
  let result: Awaited<ReturnType<typeof registrar.register>>;
  try {
    result = await registrar.register(request);
  } catch {
    // The outcome is unknown. The same idempotency key returns the first answer, or tries again.
    try {
      result = await registrar.register(request);
    } catch (again) {
      const reason = `The registrar did not answer: ${again instanceof Error ? again.message : "unknown error"}`;
      await refund(reason);
      await alertOperators(deps, {
        subject: `Soroi Deploy: check ${domain} at ${order.registrar}`,
        title: `Check ${domain} at ${order.registrar}`,
        mark: domain,
        body: [
          `Registering ${domain} (order ${order.id}) failed twice without a clear answer. Soroi Deploy refunded the card. Check that ${order.registrar} did not register it anyway.`,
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
          `Registering ${domain} failed because the ${order.registrar} balance is too low. Top it up.`,
        ],
      });
    }
    throw failed(
      result.reason === "insufficient_funds"
        ? `Soroi Deploy could not register ${domain} right now. Your card was refunded. Try again later.`
        : `The registrar refused ${domain}: ${result.message} Your card was refunded.`,
    );
  }

  const now = deps.now();
  const [registration] = await db
    .insert(DomainRegistration)
    .values({
      workspaceId: workspace.id,
      name: domain,
      tld: tldOf(domain),
      registrar: order.registrar,
      zoneResourceId: zone.id,
      expiresAt: result.expiresAt ?? new Date(now.getTime() + YEAR_MS),
      autoRenew: input.autoRenew,
      renewalCents:
        (await quoteRenewalCents(db, order, deps)) ?? order.amountCents,
    })
    .onConflictDoUpdate({
      target: DomainRegistration.name,
      set: { zoneResourceId: zone.id },
    })
    .returning();
  if (!registration)
    throw new Error("Domain registration insert returned no row.");

  const warnings = [...result.warnings];
  try {
    await registrar.setRegistrarAutoRenew(domain, false);
  } catch (error) {
    warnings.push(
      `Turning off the registrar's own auto-renew failed: ${error instanceof Error ? error.message : "unknown"}`,
    );
  }
  await setRegistrationNameservers(db, registration, nameservers, deps, actor);

  order = await moveOrder(db, order, "active", {
    registrationId: registration.id,
    completedAt: new Date(),
  });
  await recordEvent(db, {
    workspaceId: workspace.id,
    actor,
    type: "domain.registered",
    subject: { type: "domain", id: registration.id, label: domain },
    details: {
      orderId: order.id,
      registrar: order.registrar,
      amountCents: order.amountCents,
      expiresAt: registration.expiresAt.toISOString(),
      ...(warnings.length > 0 ? { warnings } : {}),
    },
  });
  return purchaseResult(db, order);
}

// The renewal selling price at purchase time, for reminders and the domain page.
export async function quoteRenewalCents(
  db: DbOrTx,
  order: OrderRow,
  deps: DomainDeps,
) {
  try {
    const registrar = requireRegistrar(
      await deps.registrars(),
      order.registrar,
    );
    const tld = tldOf(order.domain);
    const [price] = await registrar.getPrices([tld]);
    if (!price) return null;
    return sellingCents(price.renewal, await loadPricing(db, deps));
  } catch {
    return null;
  }
}

// Points the domain at its Hetzner zone. A failure keeps the domain; the daily job tries again.
export async function setRegistrationNameservers(
  db: DbOrTx,
  registration: typeof DomainRegistration.$inferSelect,
  nameservers: string[],
  deps: DomainDeps,
  actor: AuditActor,
) {
  try {
    const registrar = requireRegistrar(
      await deps.registrars(),
      registration.registrar,
    );
    await registrar.setNameservers(registration.name, nameservers);
    await db
      .update(DomainRegistration)
      .set({ nameserversSetAt: deps.now() })
      .where(eq(DomainRegistration.id, registration.id));
    return true;
  } catch (error) {
    await recordEvent(db, {
      workspaceId: registration.workspaceId,
      actor,
      type: "domain.nameservers_failed",
      subject: {
        type: "domain",
        id: registration.id,
        label: registration.name,
      },
      details: { error: error instanceof Error ? error.message : "unknown" },
    });
    return false;
  }
}
