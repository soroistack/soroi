import { count, inArray } from "drizzle-orm";
import { page } from "~/features/pages/server/schema";
import { db } from "~/platform/db";

// Pages per workspace, for the workspace switcher.
export async function pageCounts(workspaceIds: string[]) {
  if (workspaceIds.length === 0) return new Map<string, number>();
  const rows = await db
    .select({ workspaceId: page.workspaceId, items: count() })
    .from(page)
    .where(inArray(page.workspaceId, workspaceIds))
    .groupBy(page.workspaceId);
  return new Map(rows.map((row) => [row.workspaceId, row.items]));
}
