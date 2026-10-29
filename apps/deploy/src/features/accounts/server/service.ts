import type { DbOrTx } from "~/platform/db";
import { inArray } from "drizzle-orm";
import { user } from "~/features/accounts/server/auth-schema";

export async function getUserEmails(db: DbOrTx, userIds: string[]) {
  if (userIds.length === 0) return new Map<string, string>();
  const rows = await db
    .select({ id: user.id, email: user.email })
    .from(user)
    .where(inArray(user.id, userIds));
  return new Map(rows.map((row) => [row.id, row.email]));
}
