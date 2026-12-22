import type { AuditActor } from "~/features/audit/server/service";
import type {
  ApprovalLevel,
  WorkspaceRefusal,
  WorkspaceRole,
  WorkspaceStatus,
} from "~/features/workspaces/workspaces";
import type { DbOrTx } from "~/platform/db";
import { count, desc, eq, ilike, inArray, isNull, or } from "drizzle-orm";
import {
  findUserByEmail,
  membersOf,
  membershipOf,
  membershipsOf,
  ownersOf,
  workspacesOwnedByEmail,
} from "~/features/accounts/server/service";
import { appCountsByWorkspace } from "~/features/apps/server/service";
import { recordEvent } from "~/features/audit/server/service";
import { Workspace } from "~/features/workspaces/server/schema";
import { toWorkspaceRole } from "~/features/workspaces/workspaces";

const workspaceColumns = {
  id: Workspace.id,
  name: Workspace.name,
  status: Workspace.status,
  hetznerProjectId: Workspace.hetznerProjectId,
  createdAt: Workspace.createdAt,
};

export type WorkspaceRow = typeof Workspace.$inferSelect;

export type WorkspaceAccess =
  | { ok: true; workspace: WorkspaceRow; role: WorkspaceRole }
  | { ok: false; reason: WorkspaceRefusal };

// Whether the person may act on the workspace in Deploy: a member in Soroi Account, and Deploy enabled for it.
// Refreshes the cached workspace name when Account renamed it.
export async function workspaceAccess(
  db: DbOrTx,
  userId: string,
  workspaceId: string | null,
): Promise<WorkspaceAccess> {
  if (!workspaceId) return { ok: false, reason: "no_workspace" };
  const membership = await membershipOf(userId, workspaceId);
  if (!membership) return { ok: false, reason: "not_member" };
  const row = await getWorkspaceRow(db, workspaceId);
  if (!row) return { ok: false, reason: "not_enabled" };
  const role = toWorkspaceRole(membership.role);
  if (row.name === membership.workspaceName) {
    return { ok: true, workspace: row, role };
  }
  const [renamed] = await db
    .update(Workspace)
    .set({ name: membership.workspaceName })
    .where(eq(Workspace.id, row.id))
    .returning();
  return { ok: true, workspace: renamed ?? row, role };
}

// The workspace and role, or null when the person may not act on it in Deploy.
export async function resolveWorkspace(
  db: DbOrTx,
  userId: string,
  workspaceId: string | null,
) {
  const access = await workspaceAccess(db, userId, workspaceId);
  return access.ok ? { workspace: access.workspace, role: access.role } : null;
}

// All the person's Soroi workspaces, with or without Deploy, for the workspace switcher.
export async function listSoroiWorkspaces(db: DbOrTx, userId: string) {
  const memberships = await membershipsOf(userId);
  const ids = memberships.map((membership) => membership.workspaceId);
  const appCounts = await appCountsByWorkspace(db, ids);
  return memberships.map((membership) => ({
    id: membership.workspaceId,
    name: membership.workspaceName,
    role: toWorkspaceRole(membership.role),
    itemCount: appCounts.get(membership.workspaceId) ?? 0,
  }));
}

// The person's Soroi workspaces that have Deploy enabled, oldest membership first.
export async function listWorkspacesForUser(db: DbOrTx, userId: string) {
  const memberships = await membershipsOf(userId);
  if (memberships.length === 0) return [];
  const rows = await db
    .select({ id: Workspace.id, status: Workspace.status })
    .from(Workspace)
    .where(
      inArray(
        Workspace.id,
        memberships.map((membership) => membership.workspaceId),
      ),
    );
  const status = new Map(rows.map((row) => [row.id, row.status]));
  return memberships.flatMap((membership) => {
    const workspaceStatus = status.get(membership.workspaceId);
    return workspaceStatus
      ? [
          {
            id: membership.workspaceId,
            name: membership.workspaceName,
            status: workspaceStatus,
            role: toWorkspaceRole(membership.role),
          },
        ]
      : [];
  });
}

export async function listMemberUserIds(workspaceId: string) {
  const members = await membersOf(workspaceId);
  return members.map((member) => member.userId);
}

// Turns Deploy on for a Soroi workspace: its settings row gets the same id. Running it again changes nothing.
export async function enableWorkspace(
  db: DbOrTx,
  workspace: { id: string; name: string },
) {
  const [created] = await db
    .insert(Workspace)
    .values({ id: workspace.id, name: workspace.name })
    .onConflictDoNothing({ target: Workspace.id })
    .returning();
  if (created) return { created: true as const, workspace: created };
  const existing = await getWorkspaceRow(db, workspace.id);
  if (!existing) throw new Error("Enabled workspace row is missing.");
  return { created: false as const, workspace: existing };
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
  const owners = await ownersOf(workspaces.map((workspace) => workspace.id));
  return workspaces.map((workspace) => ({
    ...workspace,
    ownerId: owners.get(workspace.id)?.userId ?? null,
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
  const members = (await membersOf(workspaceId)).map((member) => ({
    ...member,
    role: toWorkspaceRole(member.role),
  }));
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
  const q = input.q?.trim();
  const pattern = q ? `%${q.replace(/[\\%_]/g, (char) => `\\${char}`)}%` : null;
  const ownedIds = pattern ? await workspacesOwnedByEmail(pattern) : [];
  const rows = await db
    .select(workspaceColumns)
    .from(Workspace)
    .where(
      pattern
        ? or(
            ilike(Workspace.name, pattern),
            ownedIds.length > 0 ? inArray(Workspace.id, ownedIds) : undefined,
          )
        : undefined,
    )
    .orderBy(desc(Workspace.createdAt))
    .limit(input.limit);
  const owners = await ownersOf(rows.map((row) => row.id));
  return rows.map((row) => ({
    ...row,
    ownerEmail: owners.get(row.id)?.email ?? null,
  }));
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

// Dev seeds: the person with this e-mail and their first workspace that has Deploy enabled.
export async function findDeployWorkspaceForEmail(db: DbOrTx, email: string) {
  const person = await findUserByEmail(email);
  if (!person) return null;
  const [workspace] = await listWorkspacesForUser(db, person.id);
  return workspace ? { userId: person.id, workspaceId: workspace.id } : null;
}

// Only the owner changes it (the router checks). The audit log keeps the old and new level.
export async function setApprovalLevel(
  db: DbOrTx,
  args: {
    workspace: WorkspaceRow;
    level: ApprovalLevel;
    actor: AuditActor;
  },
) {
  const from = args.workspace.approvalLevel;
  if (from === args.level) return;
  await db
    .update(Workspace)
    .set({ approvalLevel: args.level })
    .where(eq(Workspace.id, args.workspace.id));
  await recordEvent(db, {
    workspaceId: args.workspace.id,
    actor: args.actor,
    type: "workspace.approval_level_changed",
    subject: {
      type: "workspace",
      id: args.workspace.id,
      label: args.workspace.name,
    },
    details: { from, to: args.level },
  });
}
