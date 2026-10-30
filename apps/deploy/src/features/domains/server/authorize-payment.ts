import type { DomainDeps } from "~/features/domains/server/domain-deps";
import type { OrderRow } from "~/features/domains/server/orders";
import type { DbOrTx } from "~/platform/db";
import { TRPCError } from "@trpc/server";
import { z } from "zod/v4";
import { chargeWorkspaceCard } from "~/features/billing/server/service";
import { requireCharges } from "~/features/domains/server/domain-deps";
import {
  claimOrder,
  findOrder,
  moveOrder,
  updateOrder,
} from "~/features/domains/server/orders";
import { purchaseOrderKey } from "~/features/domains/server/purchase";
import {
  manualRenewOrderKey,
  quoteRenewal,
} from "~/features/domains/server/renewals";
import {
  checkDomainSpendCap,
  getOwnedRegistration,
  quoteDomain,
} from "~/features/domains/server/service";
import { getStoredPlan } from "~/features/operations/server/service";

export type PaymentAuthorization =
  | { status: "ready" }
  | { status: "requires_action"; clientSecret: string };

const purchaseInput = z.object({ domain: z.string() });
const renewInput = z.object({ registrationId: z.uuid() });

interface PayableStep {
  operation: "domain.purchase" | "domain.renew";
  input: unknown;
  label: string;
  amountCents: number;
}

// The domain payments of a plan: the plan itself, or the domain steps of a bundle.
function payableSteps(
  plan: NonNullable<Awaited<ReturnType<typeof getStoredPlan>>>,
) {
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
  return steps.filter(
    (step): step is PayableStep =>
      (step.operation === "domain.purchase" ||
        step.operation === "domain.renew") &&
      step.amountCents > 0,
  );
}

function refused(message: string) {
  return new TRPCError({ code: "PRECONDITION_FAILED", message });
}

// Authorizes the card for a plan's domain payments while the person is in the browser, so the
// bank can ask for 3-D Secure. Call it again after the browser confirmed: it then reports ready.
// Execute captures the authorization. Nothing is charged until then.
export async function authorizePlanPayment(
  db: DbOrTx,
  input: { workspaceId: string; planId: string },
  deps: DomainDeps,
): Promise<PaymentAuthorization> {
  const plan = await getStoredPlan(db, input);
  if (!plan)
    throw new TRPCError({ code: "NOT_FOUND", message: "Plan not found." });
  if (plan.status !== "pending" && plan.status !== "approved") {
    throw refused(`This plan is ${plan.status}. Plan the change again.`);
  }
  const charges = await requireCharges(deps);
  for (const step of payableSteps(plan)) {
    let order: OrderRow | null;
    if (step.operation === "domain.purchase") {
      const { domain } = purchaseInput.parse(step.input);
      const orderKey = purchaseOrderKey(plan.id, domain);
      order = await findOrder(db, orderKey);
      if (!order) {
        const quote = await quoteDomain(db, domain, deps);
        order = await claimOrder(db, {
          workspaceId: input.workspaceId,
          orderKey,
          planId: plan.id,
          kind: "register",
          domain,
          registrar: quote.registrar,
          amountCents: step.amountCents,
          registrarCost: quote.registrarCost,
        });
      }
    } else {
      const { registrationId } = renewInput.parse(step.input);
      const registration = await getOwnedRegistration(
        db,
        input.workspaceId,
        registrationId,
      );
      const orderKey = manualRenewOrderKey(plan.id, registrationId);
      order = await findOrder(db, orderKey);
      if (!order) {
        const quote = await quoteRenewal(db, registration, deps);
        order = await claimOrder(db, {
          workspaceId: input.workspaceId,
          registrationId,
          orderKey,
          planId: plan.id,
          kind: "renew",
          domain: registration.name,
          registrar: registration.registrar,
          amountCents: step.amountCents,
          registrarCost: quote.registrarCost,
        });
      }
    }
    if (order.status !== "quoted") {
      if (order.status === "authorized") continue;
      throw refused(
        `This payment is already ${order.status.replace("_", " ")}.`,
      );
    }
    if (order.paymentIntentId) {
      const current = await charges.getCharge(order.paymentIntentId);
      if (current.status === "requires_capture") {
        await moveOrder(db, order, "authorized");
        continue;
      }
      if (current.status === "requires_action" && current.clientSecret) {
        return {
          status: "requires_action",
          clientSecret: current.clientSecret,
        };
      }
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
    const charged = await chargeWorkspaceCard(db, charges, {
      workspaceId: input.workspaceId,
      amountCents: order.amountCents,
      description:
        order.kind === "register"
          ? `Domain ${order.domain}, 1 year`
          : `Domain ${order.domain}, renewal for 1 year`,
      metadata: { orderId: order.id, domain: order.domain, planId: plan.id },
      idempotencyKey: `orbit-domain-auth-${order.id}`,
      mode: "authorize_on_session",
    });
    if (charged.ok) {
      await moveOrder(db, order, "authorized", {
        paymentIntentId: charged.charge.id,
      });
      continue;
    }
    if (
      charged.reason === "needs_authentication" &&
      charged.charge?.clientSecret
    ) {
      await updateOrder(db, order.id, { paymentIntentId: charged.charge.id });
      return {
        status: "requires_action",
        clientSecret: charged.charge.clientSecret,
      };
    }
    throw refused(charged.message);
  }
  return { status: "ready" };
}
