import type { DbOrTx } from "~/platform/db";
import { and, asc, eq, inArray, sql } from "drizzle-orm";
import { authMember, authUser } from "~/features/members/server/auth-tables";

export type Member = { userId: string; name: string; email: string };

// Read from the tables, not from the session API, so MCP and desktop calls without a session can use it too.
export function workspacesOf(db: DbOrTx, userId: string) {
  return db
    .select({ workspaceId: authMember.workspaceId })
    .from(authMember)
    .where(eq(authMember.userId, userId));
}

// Everyone who shares at least one workspace with the person. A calendar can be shared only with them.
export async function peopleKnownTo(
  db: DbOrTx,
  userId: string,
): Promise<Member[]> {
  const rows = await db
    .select({
      userId: authMember.userId,
      name: sql<string>`coalesce(${authUser.name}, '')`,
      // The e-mail the person picked for the workspace in Account, or their main one.
      email: sql<string>`coalesce(to_jsonb(members.*)->>'email', ${authUser.email})`,
    })
    .from(authMember)
    .innerJoin(authUser, eq(authUser.id, authMember.userId))
    .where(inArray(authMember.workspaceId, workspacesOf(db, userId)))
    .orderBy(asc(sql`lower(${authUser.name})`), asc(authUser.email));
  const seen = new Set<string>();
  return rows.filter((row) => !seen.has(row.userId) && seen.add(row.userId));
}

export async function knowsPerson(db: DbOrTx, userId: string, otherId: string) {
  const [row] = await db
    .select({ userId: authMember.userId })
    .from(authMember)
    .where(
      and(
        eq(authMember.userId, otherId),
        inArray(authMember.workspaceId, workspacesOf(db, userId)),
      ),
    )
    .limit(1);
  return row !== undefined;
}

export function displayName(member: { name: string; email: string }) {
  return member.name.trim() || member.email;
}
