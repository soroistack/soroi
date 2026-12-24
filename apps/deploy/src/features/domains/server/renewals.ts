import type { EmailBlock } from "@soroi/suite/email";
import type { AuditActor } from "~/features/audit/server/service";
import type { DomainDeps } from "~/features/domains/server/domain-deps";
import type { DeployEmail } from "~/features/email/server/send-email";
import type { DbOrTx } from "~/platform/db";
import { and, eq, inArray, isNotNull, isNull, lt, lte, or } from "drizzle-orm";
import { getUserEmails } from "~/features/accounts/server/service";
import {
  recordEvent,
  SYSTEM_AUDIT_ACTOR,
} from "~/features/audit/server/service";
import { findWorkspaceZone } from "~/features/dns/server/service";
import {
  REMINDER_DAYS,
  RENEW_DAYS_BEFORE_EXPIRY,
} from "~/features/domains/domains";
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
  updateOrder,
} from "~/features/domains/server/orders";
import {
  payOrder,
  registrarNameservers,
  setRegistrationNameservers,
} from "~/features/domains/server/purchase";
import { DomainRegistration } from "~/features/domains/server/schema";
import { sellingCents } from "~/features/domains/server/selling-price";
import {
  checkDomainSpendCap,
  loadPricing,
} from "~/features/domains/server/service";
import { getWorkspace } from "~/features/workspaces/server/service";
import { tldOf } from "~/providers/registrar/capabilities";

const DAY_MS = 24 * 60 * 60 * 1000;
const YEAR_MS = 365 * DAY_MS;
// A declined renewal is tried again once a day until the domain expires.
const RETRY_AFTER_MS = DAY_MS;

export type RegistrationRow = typeof DomainRegistration.$inferSelect;

export function autoRenewOrderKey(registration: RegistrationRow) {
  return `renew:auto:${registration.id}:${registration.expiresAt.toISOString()}`;
}

export function manualRenewOrderKey(planId: string, registrationId: string) {
  return `renew:${planId}:${registrationId}`;
}

// The registrar's renewal cost and Dokkr's selling price for one more year.
export async function quoteRenewal(
  db: DbOrTx,
  registration: Pick<RegistrationRow, "name" | "registrar">,
  deps: DomainDeps,
) {
  const registrar = requireRegistrar(
    await deps.registrars(),
    registration.registrar,
  );
  const tld = tldOf(registration.name);
  const [price] = await registrar.getPrices([tld]);
  if (!price || price.tld !== tld) {
    throw new Error(
      `${registration.registrar} has no renewal price for .${tld}.`,
    );
  }
  const pricing = await loadPricing(db, deps);
  return {
    registrarCost: price.renewal,
    priceCents: sellingCents(price.renewal, pricing),
  };
}

export type RenewalOutcome =
  | { ok: true; expiresAt: Date; orderId: string }
  | {
      ok: false;
      stage: "price" | "cap" | "charge" | "registrar";
      message: string;
    };

// Renews one year: charge the card, then renew at the registrar. A registrar failure refunds.
// The order key makes a second run continue the first one or return its result.
export async function renewRegistration(
  db: DbOrTx,
  registration: RegistrationRow,
  options: {
    orderKey: string;
    planId: string | null;
    // The amount the person approved (renew now). The job charges today's price.
    approvedCents: number | null;
    attempt: number;
    actor: AuditActor;
  },
  deps: DomainDeps,
): Promise<RenewalOutcome> {
  const charges = await requireCharges(deps);
  let order = await findOrder(db, options.orderKey);
  if (order?.status === "active") {
    const [fresh] = await db
      .select({ expiresAt: DomainRegistration.expiresAt })
      .from(DomainRegistration)
      .where(eq(DomainRegistration.id, registration.id));
    return {
      ok: true,
      expiresAt: fresh?.expiresAt ?? registration.expiresAt,
      orderId: order.id,
    };
  }
  if (
    order &&
    ["failed_refunded", "refund_failed", "canceled"].includes(order.status)
  ) {
    return {
      ok: false,
      stage: "registrar",
      message: order.failureReason ?? "This renewal failed.",
    };
  }

  if (!order || ["quoted", "payment_failed"].includes(order.status)) {
    const quote = await quoteRenewal(db, registration, deps);
    if (
      options.approvedCents !== null &&
      quote.priceCents > options.approvedCents
    ) {
      return {
        ok: false,
        stage: "price",
        message: `The renewal price went up to €${(quote.priceCents / 100).toFixed(2)}. Plan the renewal again.`,
      };
    }
    const amountCents = options.approvedCents ?? quote.priceCents;
    const cap = await checkDomainSpendCap(
      db,
      {
        workspaceId: registration.workspaceId,
        amountCents,
        now: deps.now(),
        exceptOrderKey: options.orderKey,
      },
      deps,
    );
    if (!cap.ok) return { ok: false, stage: "cap", message: cap.reason };
    order = await claimOrder(db, {
      workspaceId: registration.workspaceId,
      registrationId: registration.id,
      orderKey: options.orderKey,
      planId: options.planId,
      kind: "renew",
      domain: registration.name,
      registrar: registration.registrar,
      amountCents,
      registrarCost: quote.registrarCost,
    });
    if (["quoted", "payment_failed"].includes(order.status)) {
      order = await updateOrder(db, order.id, {
        registrarCost: quote.registrarCost,
        registrationId: registration.id,
      });
      // Off session: nobody is there for 3-D Secure. A declined try voids its invoice, and the
      // next try gets a new invoice under a new key.
      const paid = await payOrder(db, charges, order, {
        session: "off_session",
        idempotencyKey: `dokkr-domain-${order.id}-attempt-${options.attempt}`,
        actor: options.actor,
      });
      if (!paid.ok)
        return { ok: false, stage: "charge", message: paid.message };
      order = paid.order;
    }
  }

  if (order.status === "charged") {
    order = await moveOrder(db, order, "registering");
  }
  if (order.status !== "registering") {
    throw new Error(`Renewal order ${order.id} is ${order.status}.`);
  }
  const registrar = requireRegistrar(
    await deps.registrars(),
    registration.registrar,
  );
  const request = {
    domain: registration.name,
    cost: order.registrarCost,
    currentExpiry: registration.expiresAt,
    idempotencyKey: `dokkr-domain-${order.id}`,
  };
  let result: Awaited<ReturnType<typeof registrar.renew>>;
  try {
    result = await registrar.renew(request);
  } catch (error) {
    result = {
      ok: false,
      reason: "rejected",
      message: `The registrar did not answer: ${error instanceof Error ? error.message : "unknown error"}`,
    };
  }
  if (!result.ok) {
    await refundOrder(
      db,
      charges,
      order,
      { reason: result.message, actor: options.actor },
      deps,
    );
    await recordEvent(db, {
      workspaceId: registration.workspaceId,
      actor: options.actor,
      type: "domain.renewal_failed",
      subject: orderSubject(order),
      details: { orderId: order.id, reason: result.message },
    });
    await alertOperators(deps, {
      subject: `Soroi Deploy: renewing ${registration.name} failed`,
      title: `Renewing ${registration.name} failed`,
      mark: registration.name,
      body: [
        `Renewing ${registration.name} at ${registration.registrar} failed: ${result.message}`,
        `Soroi Deploy refunded the card. The domain expires on ${registration.expiresAt.toISOString()}.`,
      ],
    });
    return {
      ok: false,
      stage: "registrar",
      message: `${result.message} Your card was refunded.`,
    };
  }
  const expiresAt =
    result.expiresAt ?? new Date(registration.expiresAt.getTime() + YEAR_MS);
  await db
    .update(DomainRegistration)
    .set({
      expiresAt,
      status: registration.status === "suspended" ? "suspended" : "active",
      remindedDays: null,
      renewalAttempts: 0,
      nextRenewalAttemptAt: null,
      renewalCents: order.amountCents,
    })
    .where(eq(DomainRegistration.id, registration.id));
  order = await moveOrder(db, order, "active", { completedAt: new Date() });
  await recordEvent(db, {
    workspaceId: registration.workspaceId,
    actor: options.actor,
    type: "domain.renewed",
    subject: orderSubject(order),
    details: {
      orderId: order.id,
      amountCents: order.amountCents,
      expiresAt: expiresAt.toISOString(),
    },
  });
  return { ok: true, expiresAt, orderId: order.id };
}

// Owners and admins of the workspace get domain emails.
export async function workspaceManagerEmails(db: DbOrTx, workspaceId: string) {
  const workspace = await getWorkspace(db, workspaceId);
  if (!workspace) return [];
  const managers = workspace.members
    .filter((member) => member.role === "owner" || member.role === "admin")
    .map((member) => member.userId);
  return [...(await getUserEmails(managers)).values()];
}

export async function emailManagers(
  db: DbOrTx,
  workspaceId: string,
  email: DeployEmail,
  deps: DomainDeps,
) {
  for (const to of await workspaceManagerEmails(db, workspaceId)) {
    try {
      await deps.sendEmail({ to, ...email });
    } catch (error) {
      console.error(`Domain email to workspace ${workspaceId} failed`, error);
    }
  }
}

function day(date: Date) {
  return date.toISOString().slice(0, 10);
}

function euros(cents: number) {
  return `€${(cents / 100).toFixed(2)}`;
}

function domainPageUrl(baseUrl: string, registration: RegistrationRow) {
  return registration.zoneResourceId
    ? `${baseUrl}/domains/${registration.zoneResourceId}`
    : `${baseUrl}/domains`;
}

// Renews domains with auto-renew 30 days before they expire. A declined card gets an email and
// another try the next day.
export async function runDueRenewals(db: DbOrTx, deps: DomainDeps) {
  const now = deps.now();
  const { baseUrl } = await deps.config();
  const due = await db
    .select()
    .from(DomainRegistration)
    .where(
      and(
        inArray(DomainRegistration.status, ["active", "expired"]),
        eq(DomainRegistration.autoRenew, true),
        isNull(DomainRegistration.suspendedAt),
        lte(
          DomainRegistration.expiresAt,
          new Date(now.getTime() + RENEW_DAYS_BEFORE_EXPIRY * DAY_MS),
        ),
        or(
          isNull(DomainRegistration.nextRenewalAttemptAt),
          lte(DomainRegistration.nextRenewalAttemptAt, now),
        ),
      ),
    );
  const outcomes: { domain: string; outcome: RenewalOutcome }[] = [];
  for (const registration of due) {
    let outcome: RenewalOutcome;
    try {
      outcome = await renewRegistration(
        db,
        registration,
        {
          orderKey: autoRenewOrderKey(registration),
          planId: null,
          approvedCents: null,
          attempt: registration.renewalAttempts,
          actor: SYSTEM_AUDIT_ACTOR,
        },
        deps,
      );
    } catch (error) {
      console.error(`Renewing ${registration.name} failed`, error);
      outcome = {
        ok: false,
        stage: "registrar",
        message: error instanceof Error ? error.message : "unknown error",
      };
    }
    outcomes.push({ domain: registration.name, outcome });
    if (outcome.ok) continue;
    await db
      .update(DomainRegistration)
      .set({
        renewalAttempts: registration.renewalAttempts + 1,
        nextRenewalAttemptAt: new Date(now.getTime() + RETRY_AFTER_MS),
      })
      .where(eq(DomainRegistration.id, registration.id));
    if (outcome.stage === "charge" || outcome.stage === "cap") {
      await emailManagers(
        db,
        registration.workspaceId,
        {
          subject: `Action needed: ${registration.name} was not renewed`,
          mark: registration.name,
          body: [
            `Soroi Deploy could not renew ${registration.name}: ${outcome.message}`,
            `It expires on ${day(registration.expiresAt)}. Soroi Deploy tries again tomorrow.`,
            { button: "Update your card", url: `${baseUrl}/billing` },
            {
              link: "Or renew it yourself",
              url: domainPageUrl(baseUrl, registration),
            },
          ],
        },
        deps,
      );
    }
  }
  return outcomes;
}

// Emails owners at 30, 7 and 1 days before expiry. One email per threshold and expiry date.
export async function sendExpiryReminders(db: DbOrTx, deps: DomainDeps) {
  const now = deps.now();
  const { baseUrl } = await deps.config();
  const horizon = new Date(now.getTime() + (REMINDER_DAYS[0] + 1) * DAY_MS);
  const soon = await db
    .select()
    .from(DomainRegistration)
    .where(
      and(
        eq(DomainRegistration.status, "active"),
        lte(DomainRegistration.expiresAt, horizon),
      ),
    );
  const sent: { domain: string; days: number }[] = [];
  for (const registration of soon) {
    const daysLeft = Math.ceil(
      (registration.expiresAt.getTime() - now.getTime()) / DAY_MS,
    );
    if (daysLeft < 0) continue;
    const threshold = [...REMINDER_DAYS]
      .reverse()
      .find((days) => daysLeft <= days);
    if (threshold === undefined) continue;
    if (
      registration.remindedDays !== null &&
      registration.remindedDays <= threshold
    ) {
      continue;
    }
    const url = domainPageUrl(baseUrl, registration);
    const when = `${day(registration.expiresAt)} (in ${daysLeft} ${daysLeft === 1 ? "day" : "days"})`;
    const body: EmailBlock[] = registration.autoRenew
      ? [
          `${registration.name} renews automatically before ${when}.`,
          `Soroi Deploy charges about ${euros(registration.renewalCents)} to your card for one more year.`,
          "To let it expire instead, turn off auto-renew.",
          { button: "Open the domain", url },
        ]
      : [
          `${registration.name} expires on ${when}. Auto-renew is off.`,
          "After it expires, the domain stops working and someone else may register it.",
          {
            button: `Renew it for ${euros(registration.renewalCents)}`,
            url,
          },
        ];
    await emailManagers(
      db,
      registration.workspaceId,
      {
        subject: registration.autoRenew
          ? `${registration.name} renews in ${daysLeft} ${daysLeft === 1 ? "day" : "days"}`
          : `${registration.name} expires in ${daysLeft} ${daysLeft === 1 ? "day" : "days"}`,
        mark: registration.name,
        body,
      },
      deps,
    );
    await db
      .update(DomainRegistration)
      .set({ remindedDays: threshold })
      .where(eq(DomainRegistration.id, registration.id));
    await recordEvent(db, {
      workspaceId: registration.workspaceId,
      actor: SYSTEM_AUDIT_ACTOR,
      type: "domain.reminder_sent",
      subject: {
        type: "domain",
        id: registration.id,
        label: registration.name,
      },
      details: { daysLeft, autoRenew: registration.autoRenew },
    });
    sent.push({ domain: registration.name, days: threshold });
  }
  return sent;
}

// Marks domains past their expiry date expired, and tries nameserver updates that failed before.
export async function tidyRegistrations(db: DbOrTx, deps: DomainDeps) {
  const now = deps.now();
  await db
    .update(DomainRegistration)
    .set({ status: "expired" })
    .where(
      and(
        eq(DomainRegistration.status, "active"),
        lt(DomainRegistration.expiresAt, now),
      ),
    );
  const pending = await db
    .select()
    .from(DomainRegistration)
    .where(
      and(
        eq(DomainRegistration.status, "active"),
        isNull(DomainRegistration.nameserversSetAt),
        isNotNull(DomainRegistration.zoneResourceId),
      ),
    );
  for (const registration of pending) {
    const zone = await findWorkspaceZone(
      db,
      registration.workspaceId,
      registration.name,
    );
    if (!zone) continue;
    await setRegistrationNameservers(
      db,
      registration,
      registrarNameservers(zone.nameservers),
      deps,
      SYSTEM_AUDIT_ACTOR,
    );
  }
}

// The daily domain job: renewals first, then reminders for what is still due, then upkeep.
export async function runDomainDailyJob(db: DbOrTx, deps: DomainDeps) {
  const renewals = await runDueRenewals(db, deps);
  const reminders = await sendExpiryReminders(db, deps);
  await tidyRegistrations(db, deps);
  return { renewals, reminders };
}
