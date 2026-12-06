import type { DbOrTx } from "~/platform/db";
import { and, eq, inArray, isNull } from "drizzle-orm";
import { logActivity } from "~/features/activity/server/log";
import {
  project,
  projectAccess,
  share,
  vaultKeyGrant,
} from "~/platform/schema";

// Ends a person's active grants in one project, or in every project of the workspace.
// Also ends the share links that the person made in those projects.
export async function endGrants(
  db: DbOrTx,
  input: {
    workspaceId: string;
    userId: string;
    actorId: string;
    ip: string | null;
    projectId?: string;
  },
) {
  const active = await db
    .select({
      accessId: projectAccess.id,
      projectId: project.id,
      projectName: project.name,
      keyVersion: project.keyVersion,
    })
    .from(projectAccess)
    .innerJoin(project, eq(project.id, projectAccess.projectId))
    .where(
      and(
        eq(project.workspaceId, input.workspaceId),
        eq(projectAccess.userId, input.userId),
        isNull(projectAccess.revokedAt),
        input.projectId ? eq(project.id, input.projectId) : undefined,
      ),
    );
  if (active.length === 0) return [];

  await db
    .update(projectAccess)
    .set({ revokedAt: new Date(), revokedBy: input.actorId })
    .where(
      inArray(
        projectAccess.id,
        active.map((row) => row.accessId),
      ),
    );
  // A revoked person must not keep a way in through a link they made.
  await db
    .update(share)
    .set({ sealed: null, viewsLeft: 0 })
    .where(
      and(
        eq(share.createdBy, input.userId),
        inArray(
          share.projectId,
          active.map((row) => row.projectId),
        ),
      ),
    );
  // End-to-end vaults: the server drops the person's sealed key copies, and the next member
  // who syncs makes a new key. Items the person already decrypted stay on the rotation list.
  const e2eIds = active
    .filter((row) => row.keyVersion !== null)
    .map((row) => row.projectId);
  if (e2eIds.length > 0) {
    await db
      .delete(vaultKeyGrant)
      .where(
        and(
          eq(vaultKeyGrant.userId, input.userId),
          inArray(vaultKeyGrant.projectId, e2eIds),
        ),
      );
    await db
      .update(project)
      .set({ rotateDue: true })
      .where(inArray(project.id, e2eIds));
  }
  await logActivity(
    db,
    active.map((row) => ({
      workspaceId: input.workspaceId,
      projectId: row.projectId,
      actorId: input.actorId,
      subjectId: input.userId,
      action: "access.revoke" as const,
      label: row.projectName,
      ip: input.ip,
    })),
  );
  return active;
}
