import { count, inArray } from "drizzle-orm";
import { workbook } from "~/features/workbooks/server/schema";
import { db } from "~/platform/db";

// Sheets per workspace, for the workspace switcher.
export async function sheetCounts(workspaceIds: string[]) {
  if (workspaceIds.length === 0) return new Map<string, number>();
  const rows = await db
    .select({ workspaceId: workbook.workspaceId, items: count() })
    .from(workbook)
    .where(inArray(workbook.workspaceId, workspaceIds))
    .groupBy(workbook.workspaceId);
  return new Map(rows.map((row) => [row.workspaceId, row.items]));
}
