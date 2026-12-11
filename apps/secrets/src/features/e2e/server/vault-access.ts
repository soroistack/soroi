import type { DbOrTx } from "~/platform/db";
import { and, eq, isNull, or } from "drizzle-orm";
import { project, projectAccess } from "~/platform/schema";

export interface VaultAccess {
  project: typeof project.$inferSelect;
  canEdit: boolean;
}

// The vaults one person can open: team vaults of the current workspace with an active grant,
// and their own personal vault. Admin status alone opens nothing.
export async function accessibleVaults(
  db: DbOrTx,
  userId: string,
  workspaceId: string | null,
): Promise<VaultAccess[]> {
  const rows = await db
    .select({ project, canEdit: projectAccess.canEdit })
    .from(project)
    .leftJoin(
      projectAccess,
      and(
        eq(projectAccess.projectId, project.id),
        eq(projectAccess.userId, userId),
        isNull(projectAccess.revokedAt),
      ),
    )
    .where(
      or(
        and(eq(project.kind, "personal"), eq(project.ownerId, userId)),
        workspaceId
          ? and(eq(project.kind, "team"), eq(project.workspaceId, workspaceId))
          : undefined,
      ),
    );
  return rows.flatMap((row) => {
    if (row.project.kind === "personal") {
      return [{ project: row.project, canEdit: true }];
    }
    return row.canEdit === null
      ? []
      : [{ project: row.project, canEdit: row.canEdit }];
  });
}

export async function vaultAccess(
  db: DbOrTx,
  userId: string,
  workspaceId: string | null,
  vaultId: string,
) {
  const vaults = await accessibleVaults(db, userId, workspaceId);
  return vaults.find((vault) => vault.project.id === vaultId);
}
