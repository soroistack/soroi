import { count, inArray } from "drizzle-orm";
import { document } from "~/features/documents/server/schema";
import { db } from "~/platform/db";

// Documents per workspace, for the workspace switcher.
export async function documentCounts(workspaceIds: string[]) {
  if (workspaceIds.length === 0) return new Map<string, number>();
  const rows = await db
    .select({ workspaceId: document.workspaceId, items: count() })
    .from(document)
    .where(inArray(document.workspaceId, workspaceIds))
    .groupBy(document.workspaceId);
  return new Map(rows.map((row) => [row.workspaceId, row.items]));
}
