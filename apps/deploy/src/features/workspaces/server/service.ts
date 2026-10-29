import type { DbOrTx } from "~/platform/db";
import { and, asc, eq } from "drizzle-orm";
import {
  Workspace,
  WorkspaceMember,
} from "~/features/workspaces/server/schema";

export async function createPersonalWorkspace(
  db: DbOrTx,
  owner: { id: string; name: string },
) {
  const [workspace] = await db
    .insert(Workspace)
    .values({ name: owner.name ? `${owner.name}'s workspace` : "My workspace" })
    .returning();
  if (!workspace) throw new Error("Workspace insert returned no row.");
  await db
    .insert(WorkspaceMember)
    .values({ workspaceId: workspace.id, userId: owner.id, role: "owner" });
  return workspace;
}

// The workspace a request acts on. Uses the requested ID when the user is a member, else the oldest membership.
export async function resolveWorkspace(
  db: DbOrTx,
  userId: string,
  requestedId: string | null,
) {
  const rows = await db
    .select({ workspace: Workspace, role: WorkspaceMember.role })
    .from(WorkspaceMember)
    .innerJoin(Workspace, eq(Workspace.id, WorkspaceMember.workspaceId))
    .where(
      and(
        eq(WorkspaceMember.userId, userId),
        requestedId ? eq(Workspace.id, requestedId) : undefined,
      ),
    )
    .orderBy(asc(WorkspaceMember.createdAt))
    .limit(1);
  return rows[0] ?? null;
}
