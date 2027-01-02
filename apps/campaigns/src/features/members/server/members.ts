import type { DbOrTx } from "~/platform/db";
import { and, eq } from "drizzle-orm";
import { authMember } from "~/features/members/server/auth-tables";

export async function memberRole(
  db: DbOrTx,
  workspaceId: string,
  userId: string,
) {
  const [row] = await db
    .select({ role: authMember.role })
    .from(authMember)
    .where(
      and(
        eq(authMember.workspaceId, workspaceId),
        eq(authMember.userId, userId),
      ),
    );
  return row?.role ?? null;
}
