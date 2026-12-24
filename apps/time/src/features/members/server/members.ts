import type { DbOrTx } from "~/platform/db";
import { and, asc, eq, sql } from "drizzle-orm";
import { isAdminRole } from "~/features/members/roles";
import { authMember, authUser } from "~/features/members/server/auth-tables";

export type Member = {
  userId: string;
  name: string;
  email: string;
  role: string;
};

// Read from the tables, not from the session API, so MCP and token calls without a session can use it too.
export function workspaceMembers(
  db: DbOrTx,
  workspaceId: string,
): Promise<Member[]> {
  return db
    .select({
      userId: authMember.userId,
      // A name and an e-mail set for this workspace in Account replace the ones of the account.
      name: sql<string>`coalesce(nullif(to_jsonb(members.*)->>'name', ''), ${authUser.name}, '')`,
      email: sql<string>`coalesce(to_jsonb(members.*)->>'email', ${authUser.email})`,
      role: authMember.role,
    })
    .from(authMember)
    .innerJoin(authUser, eq(authUser.id, authMember.userId))
    .where(eq(authMember.workspaceId, workspaceId))
    .orderBy(
      asc(
        sql`lower(coalesce(nullif(to_jsonb(members.*)->>'name', ''), ${authUser.name}))`,
      ),
      asc(authUser.email),
    );
}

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

export async function isWorkspaceAdmin(
  db: DbOrTx,
  workspaceId: string,
  userId: string,
) {
  return isAdminRole(await memberRole(db, workspaceId, userId));
}

export function displayName(member: { name: string; email: string }) {
  return member.name.trim() || member.email;
}
