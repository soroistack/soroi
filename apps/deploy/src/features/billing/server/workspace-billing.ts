import type { DbOrTx } from "~/platform/db";
import { eq } from "drizzle-orm";
import { DEFAULT_CAP_CEILING_CENTS } from "~/features/billing/billing";
import { WorkspaceBilling } from "~/features/billing/server/schema";
import { env } from "~/platform/env";

const columns = {
  workspaceId: WorkspaceBilling.workspaceId,
  spendCapCents: WorkspaceBilling.spendCapCents,
  capCeilingCents: WorkspaceBilling.capCeilingCents,
  unpaidStage: WorkspaceBilling.unpaidStage,
};

function defaultsFor(workspaceId: string) {
  return {
    workspaceId,
    spendCapCents: Math.min(
      env.DEFAULT_SPEND_CAP_CENTS,
      DEFAULT_CAP_CEILING_CENTS,
    ),
    capCeilingCents: DEFAULT_CAP_CEILING_CENTS,
    unpaidStage: "none" as const,
  };
}

// The stored row, or the defaults when the workspace has none yet. Never writes.
export async function getWorkspaceBilling(db: DbOrTx, workspaceId: string) {
  const [row] = await db
    .select(columns)
    .from(WorkspaceBilling)
    .where(eq(WorkspaceBilling.workspaceId, workspaceId));
  return row ?? defaultsFor(workspaceId);
}

export async function updateWorkspaceBilling(
  db: DbOrTx,
  workspaceId: string,
  changes: Partial<
    Pick<
      typeof WorkspaceBilling.$inferSelect,
      "spendCapCents" | "capCeilingCents" | "unpaidStage"
    >
  >,
) {
  const [row] = await db
    .insert(WorkspaceBilling)
    .values({ ...defaultsFor(workspaceId), ...changes })
    .onConflictDoUpdate({ target: WorkspaceBilling.workspaceId, set: changes })
    .returning(columns);
  if (!row) throw new Error("Workspace billing upsert returned no row.");
  return row;
}
