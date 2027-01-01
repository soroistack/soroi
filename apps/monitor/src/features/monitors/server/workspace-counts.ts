import { count, inArray } from "drizzle-orm";
import { monitor } from "~/features/monitors/server/schema";
import { statusDb } from "~/platform/postgres";

// Monitors per workspace, for the workspace switcher.
export async function monitorCounts(workspaceIds: string[]) {
  if (workspaceIds.length === 0) return new Map<string, number>();
  const rows = await statusDb
    .select({ workspaceId: monitor.workspaceId, items: count() })
    .from(monitor)
    .where(inArray(monitor.workspaceId, workspaceIds))
    .groupBy(monitor.workspaceId);
  return new Map(rows.map((row) => [row.workspaceId, row.items]));
}
