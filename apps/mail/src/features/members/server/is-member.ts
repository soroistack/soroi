import type { DbOrTx } from "~/platform/db";
import { and, eq } from "drizzle-orm";
import { authMember } from "~/features/members/server/auth-tables";

/** For calls without a session: agents and incoming mail. */
export async function isMember(
  db: DbOrTx,
  person: { workspaceId: string; userId: string },
) {
  const [row] = await db
    .select({ role: authMember.role })
    .from(authMember)
    .where(
      and(
        eq(authMember.workspaceId, person.workspaceId),
        eq(authMember.userId, person.userId),
      ),
    );
  return Boolean(row);
}
