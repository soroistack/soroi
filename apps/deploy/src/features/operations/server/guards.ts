import type { PlanChecks } from "~/features/operations/operations";
import type {
  OperationContext,
  PlanDraft,
} from "~/features/operations/server/define-operation";

export type Guard = (
  ctx: OperationContext,
  draft: PlanDraft,
) => Promise<PlanChecks["quota"]>;

export interface Guards {
  checkQuota: Guard;
  checkSpendCap: Guard;
}

// Billing loads on first use. A static import would pull the server env into every module that imports the guards.
const billing = () => import("~/features/billing/server/service");

// The hosted-product checks: card, spend cap and quota. Kept for a multi-tenant Dokkr and its tests.
export const billingGuards: Guards = {
  checkQuota: async (ctx, draft) =>
    draft.quota
      ? (await billing()).checkPlanQuota(ctx.db, ctx.workspace.id, draft.quota)
      : { ok: true },
  checkSpendCap: async (ctx, draft) =>
    draft.paid
      ? (await billing()).checkPlanSpendCap(ctx.db, ctx.workspace.id, draft)
      : { ok: true },
};

// Dokkr runs for its owner only, on the owner's own Hetzner token. Hetzner bills the owner directly,
// so there is no card, spend cap or quota to check. Tests pass their own guards through OperationsDeps.
export const defaultGuards: Guards = {
  checkQuota: () => Promise.resolve({ ok: true }),
  checkSpendCap: () => Promise.resolve({ ok: true }),
};

export async function runGuards(
  guards: Guards,
  ctx: OperationContext,
  draft: PlanDraft,
): Promise<PlanChecks> {
  const [quota, spendCap] = await Promise.all([
    guards.checkQuota(ctx, draft),
    guards.checkSpendCap(ctx, draft),
  ]);
  return { quota, spendCap };
}

// The first failed check, or null when the plan may run.
export function blockedReason(checks: PlanChecks) {
  if (!checks.quota.ok) return checks.quota.reason;
  if (!checks.spendCap.ok) return checks.spendCap.reason;
  return null;
}
