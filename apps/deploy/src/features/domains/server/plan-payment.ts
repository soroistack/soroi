import type { AuditActor } from "~/features/audit/server/service";
import type { DomainDeps } from "~/features/domains/server/domain-deps";
import type { OrderRow } from "~/features/domains/server/orders";
import type { DbOrTx } from "~/platform/db";
import { TRPCError } from "@trpc/server";
import { z } from "zod/v4";
import { requireCharges } from "~/features/domains/server/domain-deps";
import { claimOrder, findOrder } from "~/features/domains/server/orders";
import { payOrder, purchaseOrderKey } from "~/features/domains/server/purchase";
import {
  manualRenewOrderKey,
  quoteRenewal,
} from "~/features/domains/server/renewals";
import {
  checkDomainSpendCap,
  getOwnedRegistration,
  quoteDomain,
  quoteTransfer,
} from "~/features/domains/server/service";
import { transferOrderKey } from "~/features/domains/server/transfer";
import { getStoredPlan } from "~/features/operations/server/service";

export type PlanPayment =
  | { status: "ready" }
  | { status: "requires_action"; clientSecret: string };

const domainInput = z.object({ domain: z.string() });
const renewInput = z.object({ registrationId: z.uuid() });

const PAYABLE = [
  "domain.purchase",
  "domain.renew",
  "domain.transfer_in",
] as const;
type PayableOperation = (typeof PAYABLE)[number];

interface PayableStep {
  operation: PayableOperation;
  input: unknown;
  label: string;
  amountCents: number;
}

function isPayable(operation: string): operation is PayableOperation {
  return PAYABLE.some((entry) => entry === operation);
}

// The domain payments of a plan: the plan itself, or the domain steps of a bundle.
function payableSteps(
  plan: NonNullable<Awaited<ReturnType<typeof getStoredPlan>>>,
): PayableStep[] {
  const steps = plan.draft.bundle
    ? plan.draft.bundle.steps.map((step) => ({
        operation: step.operation,
        input: step.input,
        label: step.subject.label,
        amountCents: step.cost.oneOffCents ?? 0,
      }))
    : [
        {
          operation: plan.operation,
          input: plan.input,
          label: plan.draft.subject.label,
          amountCents: plan.draft.cost.oneOffCents ?? 0,
        },
      ];
  return steps.flatMap((step) =>
    isPayable(step.operation) && step.amountCents > 0
      ? [{ ...step, operation: step.operation }]
      : [],
  );
}

function refused(message: string) {
  return new TRPCError({ code: "PRECONDITION_FAILED", message });
}

// The order of one payable step: the one already there, or a new quoted one at today's cost.
async function orderFor(
  db: DbOrTx,
  input: { workspaceId: string; planId: string },
  step: PayableStep,
  deps: DomainDeps,
): Promise<OrderRow> {
  const base = {
    workspaceId: input.workspaceId,
    planId: input.planId,
    amountCents: step.amountCents,
  };
  switch (step.operation) {
    case "domain.purchase": {
      const { domain } = domainInput.parse(step.input);
      const orderKey = purchaseOrderKey(input.planId, domain);
      const found = await findOrder(db, orderKey);
      if (found) return found;
      const quote = await quoteDomain(db, domain, deps);
      return claimOrder(db, {
        ...base,
        orderKey,
        kind: "register",
        domain,
        registrar: quote.registrar,
        registrarCost: quote.registrarCost,
      });
    }
    case "domain.transfer_in": {
      const { domain } = domainInput.parse(step.input);
      const orderKey = transferOrderKey(input.planId, domain);
      const found = await findOrder(db, orderKey);
      if (found) return found;
      const quote = await quoteTransfer(db, input.workspaceId, domain, deps);
      return claimOrder(db, {
        ...base,
        orderKey,
        kind: "transfer",
        domain,
        registrar: quote.registrar,
        registrarCost: quote.registrarCost,
      });
    }
    case "domain.renew": {
      const { registrationId } = renewInput.parse(step.input);
      const registration = await getOwnedRegistration(
        db,
        input.workspaceId,
        registrationId,
      );
      const orderKey = manualRenewOrderKey(input.planId, registrationId);
      const found = await findOrder(db, orderKey);
      if (found) return found;
      const quote = await quoteRenewal(db, registration, deps);
      return claimOrder(db, {
        ...base,
        registrationId,
        orderKey,
        kind: "renew",
        domain: registration.name,
        registrar: registration.registrar,
        registrarCost: quote.registrarCost,
      });
    }
  }
}

// Pays a plan's domain invoices while the person is in the browser, right before confirm, so the
// bank can ask for 3-D Secure. "requires_action": the browser runs Stripe.js handleNextAction
// with the invoice's client secret, then calls this again, which then reports ready.
// Invoices cannot be authorized and captured later, so the money moves here. A paid order whose
// plan never runs is refunded by settleAbandonedOrders.
export async function payPlanDomains(
  db: DbOrTx,
  input: { workspaceId: string; planId: string; actor: AuditActor },
  deps: DomainDeps,
): Promise<PlanPayment> {
  const plan = await getStoredPlan(db, input);
  if (!plan) {
    throw new TRPCError({ code: "NOT_FOUND", message: "Plan not found." });
  }
  if (plan.status !== "pending" && plan.status !== "approved") {
    throw refused(`This plan is ${plan.status}. Plan the change again.`);
  }
  const charges = await requireCharges(deps);
  for (const step of payableSteps(plan)) {
    const order = await orderFor(db, input, step, deps);
    if (order.status === "charged") continue;
    if (order.status !== "quoted") {
      throw refused(
        `This payment is already ${order.status.replaceAll("_", " ")}.`,
      );
    }
    const cap = await checkDomainSpendCap(
      db,
      {
        workspaceId: input.workspaceId,
        amountCents: order.amountCents,
        now: deps.now(),
        exceptOrderKey: order.orderKey,
      },
      deps,
    );
    if (!cap.ok) throw refused(cap.reason);
    const paid = await payOrder(db, charges, order, {
      session: "on_session",
      idempotencyKey: `orbit-domain-${order.id}`,
      actor: input.actor,
    });
    if (paid.ok) continue;
    if (paid.clientSecret) {
      return { status: "requires_action", clientSecret: paid.clientSecret };
    }
    throw refused(paid.message);
  }
  return { status: "ready" };
}
