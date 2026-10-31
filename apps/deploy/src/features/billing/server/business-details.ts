import { randomUUID } from "node:crypto";
import type { AuditChanges } from "~/features/audit/audit";
import type { AuditActor } from "~/features/audit/server/service";
import type { VatIdStatus } from "~/features/billing/billing";
import type { StripeGateway } from "~/features/billing/server/stripe";
import type { WorkspaceBillingRow } from "~/features/billing/server/workspace-billing";
import type { DbOrTx } from "~/platform/db";
import { recordEvent } from "~/features/audit/server/service";
import {
  getWorkspaceBilling,
  updateWorkspaceBilling,
} from "~/features/billing/server/workspace-billing";

interface WorkspaceRef {
  id: string;
  name: string;
}

const STRIPE_ACTOR = { type: "system" as const, id: null, label: "Stripe" };

function workspaceSubject(workspace: WorkspaceRef) {
  return {
    type: "workspace" as const,
    id: workspace.id,
    label: workspace.name,
  };
}

function changesOf(
  before: Pick<WorkspaceBillingRow, "companyName" | "vatId">,
  after: Pick<WorkspaceBillingRow, "companyName" | "vatId">,
) {
  const changes: AuditChanges = {};
  if (before.companyName !== after.companyName) {
    changes.companyName = { from: before.companyName, to: after.companyName };
  }
  if (before.vatId !== after.vatId) {
    changes.vatId = { from: before.vatId, to: after.vatId };
  }
  return changes;
}

// Saves the company name and EU VAT ID for invoices. With a Stripe customer, Stripe checks the
// VAT ID first and nothing is saved when it refuses. Without one, cards.ts sends them later.
export async function setBusinessDetails(
  db: DbOrTx,
  gateway: StripeGateway | null,
  input: {
    workspace: WorkspaceRef;
    companyName: string | null;
    vatId: string | null;
    actor: AuditActor;
  },
) {
  const before = await getWorkspaceBilling(db, input.workspace.id);
  let vatIdStatus: VatIdStatus | null = null;
  if (before.stripeCustomerId) {
    if (!gateway) {
      throw new Error(
        "The workspace has a Stripe customer, but no Stripe key.",
      );
    }
    const result = await gateway.setBusinessDetails(before.stripeCustomerId, {
      name: input.companyName ?? input.workspace.name,
      vatId: input.vatId,
      // A new key per change: the same VAT ID added again later must create a new tax ID.
      idempotencyKey: `orbit-tax-id-${input.workspace.id}-${randomUUID()}`,
    });
    if (!result.ok) return result;
    vatIdStatus = result.verification;
  }
  const billing = await updateWorkspaceBilling(db, input.workspace.id, {
    companyName: input.companyName,
    vatId: input.vatId,
    vatIdStatus,
  });
  const changes = changesOf(before, billing);
  if (Object.keys(changes).length > 0) {
    await recordEvent(db, {
      workspaceId: input.workspace.id,
      actor: input.actor,
      type: "billing.business_details_changed",
      subject: workspaceSubject(input.workspace),
      changes,
    });
  }
  return { ok: true as const, billing };
}

// Sends details saved before the workspace had a Stripe customer. A VAT ID that Stripe refuses
// is removed, so the page never shows a VAT ID that invoices do not have.
export async function pushStoredBusinessDetails(
  db: DbOrTx,
  gateway: StripeGateway,
  input: {
    workspace: WorkspaceRef;
    customerId: string;
    billing: WorkspaceBillingRow;
  },
) {
  const { billing } = input;
  if (!billing.companyName && !billing.vatId) return;
  const result = await gateway.setBusinessDetails(input.customerId, {
    name: billing.companyName ?? input.workspace.name,
    vatId: billing.vatId,
    idempotencyKey: `orbit-tax-id-${input.customerId}-${billing.vatId ?? "none"}`,
  });
  if (result.ok) {
    await updateWorkspaceBilling(db, input.workspace.id, {
      vatIdStatus: result.verification,
    });
    return;
  }
  await updateWorkspaceBilling(db, input.workspace.id, {
    vatId: null,
    vatIdStatus: null,
  });
  await recordEvent(db, {
    workspaceId: input.workspace.id,
    actor: STRIPE_ACTOR,
    type: "billing.business_details_changed",
    subject: workspaceSubject(input.workspace),
    changes: { vatId: { from: billing.vatId, to: null } },
    details: { reason: result.message },
  });
}

// VIES answered for a VAT ID. An answer for an older VAT ID changes nothing.
export async function recordVatIdCheck(
  db: DbOrTx,
  input: { billing: WorkspaceBillingRow; vatId: string; status: VatIdStatus },
) {
  if (input.billing.vatId !== input.vatId) return;
  await updateWorkspaceBilling(db, input.billing.workspaceId, {
    vatIdStatus: input.status,
  });
}
