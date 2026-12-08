import type { DbOrTx } from "~/platform/db";
import { asc, sql } from "drizzle-orm";
import { authUser } from "~/features/members/server/auth-tables";

export { displayName, nameFromEmail } from "~/features/members/names";

export type Member = { userId: string; name: string; email: string };

// Read from the tables, not from the session API, so MCP and phone calls without a session can use it too.
// People the person knows: everyone in one of their workspaces or in one of their groups here.
function knownIds(userId: string) {
  return sql`(
    select m.user_id from auth.members m
    where m.workspace_id in (select workspace_id from auth.members where user_id = ${userId})
    union
    select f.user_id from feed.member f
    where f.user_id is not null
      and f.group_id in (select group_id from feed.member where user_id = ${userId})
  )`;
}

// The people a group can add directly. Anyone else joins by e-mail or the invite link.
export function peopleKnownTo(db: DbOrTx, userId: string): Promise<Member[]> {
  return db
    .select({
      userId: authUser.id,
      name: sql<string>`coalesce(${authUser.name}, '')`,
      email: authUser.email,
    })
    .from(authUser)
    .where(sql`${authUser.id} in ${knownIds(userId)}`)
    .orderBy(asc(sql`lower(${authUser.name})`), asc(authUser.email));
}

export async function knowsPerson(db: DbOrTx, userId: string, otherId: string) {
  const [row] = await db
    .select({ id: authUser.id })
    .from(authUser)
    .where(
      sql`${authUser.id} = ${otherId} and ${authUser.id} in ${knownIds(userId)}`,
    );
  return row !== undefined;
}

// An account with this e-mail that has proved it owns the address.
export async function verifiedUser(db: DbOrTx, email: string) {
  const [row] = await db
    .select({
      userId: authUser.id,
      name: sql<string>`coalesce(${authUser.name}, '')`,
      email: authUser.email,
    })
    .from(authUser)
    .where(
      sql`lower(${authUser.email}) = ${email} and ${authUser.emailVerifiedAt} is not null`,
    );
  return row;
}
