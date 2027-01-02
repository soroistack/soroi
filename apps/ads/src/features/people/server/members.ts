import type { DbOrTx } from "~/platform/db";
import { and, eq } from "drizzle-orm";
import { authMember } from "~/features/people/server/auth-tables";

export async function isMember(
  db: DbOrTx,
  workspaceId: string,
  userId: string,
) {
  const rows = await db
    .select({ role: authMember.role })
    .from(authMember)
    .where(
      and(
        eq(authMember.workspaceId, workspaceId),
        eq(authMember.userId, userId),
      ),
    );
  return rows.length > 0;
}
