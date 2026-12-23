import type { MemberColorId } from "@soroi/suite/member-colors";
import type { DbOrTx } from "~/platform/db";
// The subpath keeps the logo imports out of scripts that run in plain Node, like the seed.
import { assignMemberColors } from "@soroi/suite/member-colors";
import { and, asc, eq, sql } from "drizzle-orm";
import { isAdminRole } from "~/features/members/roles";
import { authMember, authUser } from "~/features/members/server/auth-tables";

export type Member = {
  userId: string;
  name: string;
  email: string;
  role: string;
  color: MemberColorId | null;
};

// Read from the tables, not from the session API, so MCP calls without a session can use it too.
export async function workspaceMembers(
  db: DbOrTx,
  workspaceId: string,
): Promise<Member[]> {
  const rows = await db
    .select({
      userId: authMember.userId,
      // A name and an e-mail set for this workspace in Account replace the ones of the account.
      name: sql<string>`coalesce(nullif(to_jsonb(members.*)->>'name', ''), ${authUser.name}, '')`,
      email: sql<string>`coalesce(to_jsonb(members.*)->>'email', ${authUser.email})`,
      role: authMember.role,
      joinedAt: authMember.createdAt,
      // Account adds the colour column. to_jsonb gives null where it does not exist, like in tests.
      color: sql<string | null>`to_jsonb(members.*)->>'color'`,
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
  const colors = assignMemberColors(workspaceId, rows);
  return rows.map(({ joinedAt: _joinedAt, ...row }) => ({
    ...row,
    color: colors.get(row.userId) ?? null,
  }));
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
