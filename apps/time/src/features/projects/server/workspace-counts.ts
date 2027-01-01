import { and, count, inArray, isNull } from "drizzle-orm";
import { project } from "~/features/projects/server/schema";
import { db } from "~/platform/db";

// Projects per workspace, for the workspace switcher.
export async function projectCounts(workspaceIds: string[]) {
  if (workspaceIds.length === 0) return new Map<string, number>();
  const rows = await db
    .select({ workspaceId: project.workspaceId, items: count() })
    .from(project)
    .where(
      and(
        inArray(project.workspaceId, workspaceIds),
        isNull(project.archivedAt),
      ),
    )
    .groupBy(project.workspaceId);
  return new Map(rows.map((row) => [row.workspaceId, row.items]));
}
