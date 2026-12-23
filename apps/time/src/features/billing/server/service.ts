import type { BillingRule } from "~/features/billing/billing";
import type { Actor } from "~/platform/actor";
import type { DbOrTx } from "~/platform/db";
import { TRPCError } from "@trpc/server";
import { and, eq } from "drizzle-orm";
import { NO_RULE } from "~/features/billing/billing";
import { billingRule, fixRule } from "~/features/billing/server/schema";

const ruleColumns = {
  minMinutes: billingRule.minMinutes,
  roundMinutes: billingRule.roundMinutes,
};

export async function getBillingRule(
  db: DbOrTx,
  workspaceId: string,
): Promise<BillingRule> {
  const [row] = await db
    .select(ruleColumns)
    .from(billingRule)
    .where(eq(billingRule.workspaceId, workspaceId));
  return row ?? NO_RULE;
}

export async function setBillingRule(
  db: DbOrTx,
  actor: Actor,
  rule: BillingRule,
) {
  if (!actor.isAdmin) {
    throw new TRPCError({
      code: "FORBIDDEN",
      message: "Only owners and admins can change billing.",
    });
  }
  const values = { ...rule, updatedAt: new Date(), updatedBy: actor.userId };
  await db
    .insert(billingRule)
    .values({ workspaceId: actor.workspaceId, ...values })
    .onConflictDoUpdate({ target: billingRule.workspaceId, set: values });
  return rule;
}

// The person's last "Fix times" rule. Before the first use, the workspace's billing rule.
export async function getFixRule(
  db: DbOrTx,
  actor: Actor,
): Promise<BillingRule> {
  const [row] = await db
    .select({
      minMinutes: fixRule.minMinutes,
      roundMinutes: fixRule.roundMinutes,
    })
    .from(fixRule)
    .where(
      and(
        eq(fixRule.workspaceId, actor.workspaceId),
        eq(fixRule.userId, actor.userId),
      ),
    );
  return row ?? getBillingRule(db, actor.workspaceId);
}

export async function saveFixRule(db: DbOrTx, actor: Actor, rule: BillingRule) {
  const values = { ...rule, updatedAt: new Date() };
  await db
    .insert(fixRule)
    .values({
      workspaceId: actor.workspaceId,
      userId: actor.userId,
      ...values,
    })
    .onConflictDoUpdate({
      target: [fixRule.workspaceId, fixRule.userId],
      set: values,
    });
}
