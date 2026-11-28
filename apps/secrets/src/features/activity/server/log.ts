import type { DbOrTx } from "~/platform/db";
import { activity } from "~/features/activity/server/schema";

export type ActivityEntry = typeof activity.$inferInsert;

export async function logActivity(
  db: DbOrTx,
  entry: ActivityEntry | ActivityEntry[],
) {
  const rows = Array.isArray(entry) ? entry : [entry];
  if (rows.length > 0) await db.insert(activity).values(rows);
}
