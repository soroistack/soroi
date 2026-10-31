import type { AuditActor } from "~/features/audit/server/service";
import type {
  CardDetails,
  StripeGateway,
} from "~/features/billing/server/stripe";
import type { DbOrTx } from "~/platform/db";
import { recordEvent } from "~/features/audit/server/service";
import { pushStoredBusinessDetails } from "~/features/billing/server/business-details";
import {
  getWorkspaceBilling,
  updateWorkspaceBilling,
} from "~/features/billing/server/workspace-billing";
import { env } from "~/platform/env";

interface WorkspaceRef {
  id: string;
  name: string;
}

// The fake card works only in development without Stripe keys. The server checks this on every call.
export function testCardAllowed() {
  return env.APP_ENV === "development" && !env.STRIPE_SECRET_KEY;
}

export function cardMode(): "stripe" | "test" | "unavailable" {
  if (env.STRIPE_SECRET_KEY && env.VITE_STRIPE_PUBLISHABLE_KEY) return "stripe";
  if (testCardAllowed()) return "test";
  return "unavailable";
}

async function ensureCustomer(
  db: DbOrTx,
  gateway: StripeGateway,
  workspace: WorkspaceRef,
  email: string,
) {
  const billing = await getWorkspaceBilling(db, workspace.id);
  if (billing.stripeCustomerId) {
    // A VAT ID without a status never reached Stripe, e.g. after a failed push. Try again.
    if (billing.vatId && !billing.vatIdStatus) {
      await pushStoredBusinessDetails(db, gateway, {
        workspace,
        customerId: billing.stripeCustomerId,
        billing,
      });
    }
    return billing.stripeCustomerId;
  }
  const customer = await gateway.createCustomer({
    workspaceId: workspace.id,
    name: workspace.name,
    email,
  });
  await updateWorkspaceBilling(db, workspace.id, {
    stripeCustomerId: customer.id,
  });
  await pushStoredBusinessDetails(db, gateway, {
    workspace,
    customerId: customer.id,
    billing,
  });
  return customer.id;
}

// Starts adding a card. The browser confirms the SetupIntent with Stripe Elements.
export async function startCardSetup(
  db: DbOrTx,
  gateway: StripeGateway,
  input: { workspace: WorkspaceRef; email: string },
) {
  const customerId = await ensureCustomer(
    db,
    gateway,
    input.workspace,
    input.email,
  );
  return gateway.createSetupIntent(customerId);
}

// Stores the card as the workspace's card. Records an audit event when the card changed.
export async function saveCard(
  db: DbOrTx,
  input: {
    workspace: WorkspaceRef;
    card: CardDetails;
    actor: AuditActor;
  },
) {
  const before = await getWorkspaceBilling(db, input.workspace.id);
  const after = await updateWorkspaceBilling(db, input.workspace.id, {
    stripePaymentMethodId: input.card.paymentMethodId,
    cardStatus: "active",
    cardBrand: input.card.brand,
    cardLast4: input.card.last4,
  });
  if (
    before.stripePaymentMethodId !== input.card.paymentMethodId ||
    before.cardStatus !== "active"
  ) {
    await recordEvent(db, {
      workspaceId: input.workspace.id,
      actor: input.actor,
      type: "billing.card_added",
      subject: {
        type: "workspace",
        id: input.workspace.id,
        label: input.workspace.name,
      },
      details: { brand: input.card.brand, last4: input.card.last4 },
    });
  }
  return after;
}

// Fallback for a missed webhook: reads the newest card from Stripe and makes it the default.
export async function refreshCard(
  db: DbOrTx,
  gateway: StripeGateway,
  input: { workspace: WorkspaceRef; actor: AuditActor },
) {
  const billing = await getWorkspaceBilling(db, input.workspace.id);
  if (!billing.stripeCustomerId) return billing;
  const card = await gateway.latestCard(billing.stripeCustomerId);
  if (!card) return billing;
  if (card.paymentMethodId !== billing.stripePaymentMethodId) {
    await gateway.makeDefaultCard(
      billing.stripeCustomerId,
      card.paymentMethodId,
    );
  }
  return saveCard(db, { ...input, card });
}

export async function removeCard(
  db: DbOrTx,
  input: { workspace: WorkspaceRef; actor: AuditActor },
) {
  const billing = await updateWorkspaceBilling(db, input.workspace.id, {
    stripePaymentMethodId: null,
    cardStatus: "none",
    cardBrand: null,
    cardLast4: null,
  });
  await recordEvent(db, {
    workspaceId: input.workspace.id,
    actor: input.actor,
    type: "billing.card_removed",
    subject: {
      type: "workspace",
      id: input.workspace.id,
      label: input.workspace.name,
    },
  });
  return billing;
}

export async function activateTestCard(
  db: DbOrTx,
  input: { workspace: WorkspaceRef; actor: AuditActor },
) {
  if (!testCardAllowed()) {
    return { ok: false as const, reason: "not_allowed" as const };
  }
  const billing = await saveCard(db, {
    ...input,
    card: { paymentMethodId: "test", brand: "test", last4: "4242" },
  });
  return { ok: true as const, billing };
}
