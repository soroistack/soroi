import type { UnpaidStage } from "~/features/billing/billing";
import type { DbOrTx } from "~/platform/db";
import { and, eq, inArray, isNotNull, ne } from "drizzle-orm";
import { recordEvent } from "~/features/audit/server/service";
import { WorkspaceBilling } from "~/features/billing/server/schema";
import { unpaidStage } from "~/features/billing/unpaid-stage";
import { getWorkspace } from "~/features/workspaces/server/service";

const POLICY_ACTOR = {
  type: "system" as const,
  id: null,
  label: "Unpaid invoice policy",
};

export async function recordStageChange(
  db: DbOrTx,
  input: { workspaceId: string; from: UnpaidStage; to: UnpaidStage },
) {
  const workspace = await getWorkspace(db, input.workspaceId);
  await recordEvent(db, {
    workspaceId: input.workspaceId,
    actor: POLICY_ACTOR,
    type: "billing.unpaid_stage_changed",
    subject: {
      type: "workspace",
      id: input.workspaceId,
      label: workspace?.name ?? input.workspaceId,
    },
    changes: { unpaidStage: { from: input.from, to: input.to } },
  });
}

// Moves every unpaid workspace to its current stage and records each change.
// From the power-off stage on, the workspace's payment state is "suspended".
export async function applyUnpaidPolicy(db: DbOrTx, now = new Date()) {
  const rows = await db
    .select({
      workspaceId: WorkspaceBilling.workspaceId,
      pastDueSince: WorkspaceBilling.pastDueSince,
      unpaidStage: WorkspaceBilling.unpaidStage,
      paymentState: WorkspaceBilling.paymentState,
    })
    .from(WorkspaceBilling)
    .where(
      and(
        ne(WorkspaceBilling.paymentState, "ok"),
        isNotNull(WorkspaceBilling.pastDueSince),
      ),
    );
  const changes: { workspaceId: string; from: UnpaidStage; to: UnpaidStage }[] =
    [];
  for (const row of rows) {
    const stage = unpaidStage(row.pastDueSince, now);
    if (stage === row.unpaidStage) continue;
    const suspended = stage === "power_off" || stage === "delete";
    await db
      .update(WorkspaceBilling)
      .set({
        unpaidStage: stage,
        paymentState: suspended ? "suspended" : row.paymentState,
      })
      .where(eq(WorkspaceBilling.workspaceId, row.workspaceId));
    await recordStageChange(db, {
      workspaceId: row.workspaceId,
      from: row.unpaidStage,
      to: stage,
    });
    changes.push({
      workspaceId: row.workspaceId,
      from: row.unpaidStage,
      to: stage,
    });
  }
  return changes;
}

async function workspacesInStages(db: DbOrTx, stages: UnpaidStage[]) {
  const rows = await db
    .select({ workspaceId: WorkspaceBilling.workspaceId })
    .from(WorkspaceBilling)
    .where(inArray(WorkspaceBilling.unpaidStage, stages));
  return rows.map((row) => row.workspaceId);
}

// Workspaces whose servers must be powered off for an unpaid invoice (14 days or more).
// The servers feature calls this and powers them off through the operations engine.
export function workspacesDueForPowerOff(db: DbOrTx) {
  return workspacesInStages(db, ["power_off", "delete"]);
}

// Workspaces whose resources must be deleted for an unpaid invoice (30 days or more).
// The servers feature calls this after the warning emails.
export function workspacesDueForDeletion(db: DbOrTx) {
  return workspacesInStages(db, ["delete"]);
}
