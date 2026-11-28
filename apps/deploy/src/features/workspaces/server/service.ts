import type { WorkspaceStatus } from "~/features/workspaces/workspaces";
import type { DbOrTx } from "~/platform/db";
import {
  and,
  asc,
  count,
  desc,
  eq,
  ilike,
  inArray,
  isNull,
  or,
  sql,
} from "drizzle-orm";
import {
  Workspace,
  WorkspaceMember,
} from "~/features/workspaces/server/schema";

const workspaceColumns = {
  id: Workspace.id,
  name: Workspace.name,
  status: Workspace.status,
  hetznerProjectId: Workspace.hetznerProjectId,
  createdAt: Workspace.createdAt,
};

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

export function listWorkspacesForUser(db: DbOrTx, userId: string) {
  return db
    .select({
      id: Workspace.id,
      name: Workspace.name,
      status: Workspace.status,
      role: WorkspaceMember.role,
    })
    .from(WorkspaceMember)
    .innerJoin(Workspace, eq(Workspace.id, WorkspaceMember.workspaceId))
    .where(eq(WorkspaceMember.userId, userId))
    .orderBy(asc(WorkspaceMember.createdAt));
}

export async function listMemberUserIds(db: DbOrTx, workspaceId: string) {
  const rows = await db
    .select({ userId: WorkspaceMember.userId })
    .from(WorkspaceMember)
    .where(eq(WorkspaceMember.workspaceId, workspaceId));
  return rows.map((row) => row.userId);
}

export async function renameWorkspace(
  db: DbOrTx,
  workspaceId: string,
  name: string,
) {
  const [row] = await db
    .update(Workspace)
    .set({ name })
    .where(eq(Workspace.id, workspaceId))
    .returning({ id: Workspace.id, name: Workspace.name });
  return row ?? null;
}

export async function setWorkspaceStatus(
  db: DbOrTx,
  workspaceId: string,
  status: WorkspaceStatus,
) {
  const [row] = await db
    .update(Workspace)
    .set({ status })
    .where(eq(Workspace.id, workspaceId))
    .returning(workspaceColumns);
  return row ?? null;
}

// Operator view. Includes every workspace on the platform, so only operator procedures may call it.
export async function listAllWorkspaces(db: DbOrTx) {
  const workspaces = await db
    .select(workspaceColumns)
    .from(Workspace)
    .orderBy(desc(Workspace.createdAt));
  const owners = await db
    .select({
      workspaceId: WorkspaceMember.workspaceId,
      userId: WorkspaceMember.userId,
    })
    .from(WorkspaceMember)
    .where(eq(WorkspaceMember.role, "owner"))
    .orderBy(asc(WorkspaceMember.createdAt));
  const ownerByWorkspace = new Map<string, string>();
  for (const owner of owners) {
    if (!ownerByWorkspace.has(owner.workspaceId))
      ownerByWorkspace.set(owner.workspaceId, owner.userId);
  }
  return workspaces.map((workspace) => ({
    ...workspace,
    ownerId: ownerByWorkspace.get(workspace.id) ?? null,
  }));
}

// The full workspace row, as the operations engine needs it. Null when it does not exist.
export async function getWorkspaceRow(db: DbOrTx, workspaceId: string) {
  const [workspace] = await db
    .select()
    .from(Workspace)
    .where(eq(Workspace.id, workspaceId));
  return workspace ?? null;
}

export async function getWorkspace(db: DbOrTx, workspaceId: string) {
  const [workspace] = await db
    .select(workspaceColumns)
    .from(Workspace)
    .where(eq(Workspace.id, workspaceId));
  if (!workspace) return null;
  const members = await db
    .select({
      userId: WorkspaceMember.userId,
      role: WorkspaceMember.role,
      createdAt: WorkspaceMember.createdAt,
    })
    .from(WorkspaceMember)
    .where(eq(WorkspaceMember.workspaceId, workspaceId))
    .orderBy(asc(WorkspaceMember.createdAt));
  return { ...workspace, members };
}

export async function countWorkspaces(db: DbOrTx) {
  const rows = await db
    .select({ status: Workspace.status, total: count() })
    .from(Workspace)
    .groupBy(Workspace.status);
  const [unplaced] = await db
    .select({ total: count() })
    .from(Workspace)
    .where(isNull(Workspace.hetznerProjectId));
  const byStatus = new Map(rows.map((row) => [row.status, row.total]));
  return {
    active: byStatus.get("active") ?? 0,
    suspended: byStatus.get("suspended") ?? 0,
    unplaced: unplaced?.total ?? 0,
  };
}

// Superadmin search over every workspace by name or owner email. Newest first, at most `limit`.
export async function searchAllWorkspaces(
  db: DbOrTx,
  input: { q?: string; limit: number },
) {
  // Plain SQL names: Drizzle prints select-list columns without their table, which a correlated subquery needs.
  const ownerEmail = sql<string | null>`(
    select u.email from workspace_member m join "user" u on u.id = m.user_id
    where m.workspace_id = "workspace"."id" and m.role = 'owner'
    order by m.created_at limit 1
  )`;
  const q = input.q?.trim();
  const pattern = q ? `%${q.replace(/[\\%_]/g, (char) => `\\${char}`)}%` : null;
  return db
    .select({ ...workspaceColumns, ownerEmail })
    .from(Workspace)
    .where(
      pattern
        ? or(
            ilike(Workspace.name, pattern),
            sql`${ownerEmail} ilike ${pattern}`,
          )
        : undefined,
    )
    .orderBy(desc(Workspace.createdAt))
    .limit(input.limit);
}

export async function countWorkspacesPerProject(
  db: DbOrTx,
  projectIds: string[],
) {
  if (projectIds.length === 0) return new Map<string, number>();
  const rows = await db
    .select({ projectId: Workspace.hetznerProjectId, total: count() })
    .from(Workspace)
    .where(inArray(Workspace.hetznerProjectId, projectIds))
    .groupBy(Workspace.hetznerProjectId);
  const counts = new Map<string, number>();
  for (const row of rows) {
    if (row.projectId) counts.set(row.projectId, row.total);
  }
  return counts;
}

// Locks the workspace row until the transaction ends, so two placements of one workspace cannot race.
export async function lockWorkspaceForPlacement(
  tx: DbOrTx,
  workspaceId: string,
) {
  const [row] = await tx
    .select({
      id: Workspace.id,
      hetznerProjectId: Workspace.hetznerProjectId,
    })
    .from(Workspace)
    .where(eq(Workspace.id, workspaceId))
    .for("update");
  return row ?? null;
}

export async function setWorkspaceProject(
  tx: DbOrTx,
  workspaceId: string,
  projectId: string,
) {
  await tx
    .update(Workspace)
    .set({ hetznerProjectId: projectId })
    .where(eq(Workspace.id, workspaceId));
}
