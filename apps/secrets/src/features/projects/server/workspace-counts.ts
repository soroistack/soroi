import { and, count, eq, inArray, isNull } from "drizzle-orm";
import { db } from "~/platform/db";
import { project, projectAccess } from "~/platform/schema";

// Team projects per workspace that the person can open, for the workspace switcher.
// Projects without an active grant stay out, so the count shows nothing they cannot see.
export async function projectCounts(userId: string, workspaceIds: string[]) {
  if (workspaceIds.length === 0) return new Map<string, number>();
  const rows = await db
    .select({ workspaceId: project.workspaceId, items: count() })
    .from(project)
    .innerJoin(
      projectAccess,
      and(
        eq(projectAccess.projectId, project.id),
        eq(projectAccess.userId, userId),
        isNull(projectAccess.revokedAt),
      ),
    )
    .where(
      and(eq(project.kind, "team"), inArray(project.workspaceId, workspaceIds)),
    )
    .groupBy(project.workspaceId);
  return new Map(
    rows.flatMap((row) =>
      row.workspaceId ? [[row.workspaceId, row.items] as const] : [],
    ),
  );
}
