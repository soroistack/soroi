import type { UnpaidStage } from "~/features/billing/billing";
import type { DbOrTx } from "~/platform/db";
import { inArray, ne } from "drizzle-orm";
import { recordEvent } from "~/features/audit/server/service";
import { listUnpaidWorkspaces } from "~/features/billing/server/account-billing";
import { WorkspaceBilling } from "~/features/billing/server/schema";
import { updateWorkspaceBilling } from "~/features/billing/server/workspace-billing";
import { unpaidStage } from "~/features/billing/unpaid-stage";
import { Workspace } from "~/features/workspaces/server/schema";

const POLICY_ACTOR = {
  type: "system" as const,
  id: null,
  label: "Unpaid invoice policy",
};

export async function applyUnpaidPolicy(db: DbOrTx, now = new Date()) {
  const unpaid = await listUnpaidWorkspaces();
  const staged = await db
    .select({
      workspaceId: WorkspaceBilling.workspaceId,
      unpaidStage: WorkspaceBilling.unpaidStage,
    })
    .from(WorkspaceBilling)
    .where(ne(WorkspaceBilling.unpaidStage, "none"));
  const stageBefore = new Map(
    staged.map((row) => [row.workspaceId, row.unpaidStage]),
  );
  const workspaces = await db
    .select({ id: Workspace.id, name: Workspace.name })
    .from(Workspace)
    .where(inArray(Workspace.id, [...unpaid.keys(), ...stageBefore.keys()]));
  const changes: { workspaceId: string; from: UnpaidStage; to: UnpaidStage }[] =
    [];
  for (const workspace of workspaces) {
    const from = stageBefore.get(workspace.id) ?? "none";
    const to = unpaidStage(unpaid.get(workspace.id) ?? null, now);
    if (from === to) continue;
    await updateWorkspaceBilling(db, workspace.id, { unpaidStage: to });
    await recordEvent(db, {
      workspaceId: workspace.id,
      actor: POLICY_ACTOR,
      type: "billing.unpaid_stage_changed",
      subject: { type: "workspace", id: workspace.id, label: workspace.name },
      changes: { unpaidStage: { from, to } },
    });
    changes.push({ workspaceId: workspace.id, from, to });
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
