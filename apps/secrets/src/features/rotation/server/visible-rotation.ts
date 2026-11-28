import type { DbOrTx } from "~/platform/db";
import { and, eq, isNull } from "drizzle-orm";
import { rotationItems } from "~/features/access/server/rotation";
import { project, projectAccess } from "~/platform/schema";

// Admins see the whole workspace. Others see the projects they can edit, since only they can rotate.
// The nav badge and the Rotation page both use this, so their counts agree.
export async function visibleRotation(
  db: DbOrTx,
  viewer: { userId: string; role: string; workspaceId: string },
) {
  let projectIds: string[] | undefined;
  if (viewer.role === "member") {
    const rows = await db
      .select({ id: project.id })
      .from(projectAccess)
      .innerJoin(project, eq(project.id, projectAccess.projectId))
      .where(
        and(
          eq(project.workspaceId, viewer.workspaceId),
          eq(projectAccess.userId, viewer.userId),
          eq(projectAccess.canEdit, true),
          isNull(projectAccess.revokedAt),
        ),
      );
    projectIds = rows.map((row) => row.id);
  }
  return rotationItems(db, { workspaceId: viewer.workspaceId, projectIds });
}
