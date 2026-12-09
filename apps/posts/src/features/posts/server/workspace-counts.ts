import { count, inArray } from "drizzle-orm";
import { post } from "~/features/posts/server/schema";
import { db } from "~/platform/db";

// Posts per workspace, for the workspace switcher.
export async function postCounts(workspaceIds: string[]) {
  if (workspaceIds.length === 0) return new Map<string, number>();
  const rows = await db
    .select({ workspaceId: post.workspaceId, items: count() })
    .from(post)
    .where(inArray(post.workspaceId, workspaceIds))
    .groupBy(post.workspaceId);
  return new Map(rows.map((row) => [row.workspaceId, row.items]));
}
