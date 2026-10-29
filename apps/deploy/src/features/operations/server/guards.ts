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

// Placeholders until billing. The billing phase replaces them with real quota and spend-cap checks.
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
