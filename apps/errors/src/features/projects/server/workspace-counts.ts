import { count, inArray } from "drizzle-orm";
import { db } from "~/platform/db";
import { project } from "~/platform/schema";

// Projects per workspace, for the workspace switcher.
export async function projectCounts(workspaceIds: string[]) {
  if (workspaceIds.length === 0) return new Map<string, number>();
  const rows = await db
    .select({ workspaceId: project.workspaceId, items: count() })
    .from(project)
    .where(inArray(project.workspaceId, workspaceIds))
    .groupBy(project.workspaceId);
  return new Map(rows.map((row) => [row.workspaceId, row.items]));
}
