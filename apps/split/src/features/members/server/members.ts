import type { DbOrTx } from "~/platform/db";
import { extraEmailOwner } from "@soroi/suite/extra-emails";
import { asc, sql } from "drizzle-orm";
import { authUser } from "~/features/members/server/auth-tables";
import { pool } from "~/platform/db";

export type Member = { userId: string; name: string; email: string };

// Read from the tables, not from the session API, so MCP and phone calls without a session can use it too.
// People the person knows: everyone in one of their workspaces or in one of their groups here.
function knownIds(userId: string) {
  return sql`(
    select m.user_id from auth.members m
    where m.workspace_id in (select workspace_id from auth.members where user_id = ${userId})
    union
    select p.user_id from split.person p
    where p.user_id is not null
      and p.group_id in (select group_id from split.person where user_id = ${userId})
  )`;
}

// The people a group can link directly. Anyone else joins by e-mail.
export function peopleKnownTo(db: DbOrTx, userId: string): Promise<Member[]> {
  return db
    .select({
      userId: authUser.id,
      name: sql<string>`coalesce(${authUser.name}, '')`,
      // The e-mail picked for a workspace both are in. The phone app finds the person's own row by the main one.
      email: sql<string>`case when ${authUser.id} = ${userId} then ${authUser.email} else coalesce((
        select to_jsonb(m)->>'email' from auth.members m
        where m.user_id = ${authUser.id} and to_jsonb(m)->>'email' is not null
          and m.workspace_id in (select workspace_id from auth.members where user_id = ${userId})
        order by m.workspace_id limit 1
      ), ${authUser.email}) end`,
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

// An account with this main or extra e-mail that has proved it owns the address.
export async function verifiedUser(db: DbOrTx, email: string) {
  const extraOwner = await extraEmailOwner(pool, email);
  const [row] = await db
    .select({
      userId: authUser.id,
      name: sql<string>`coalesce(${authUser.name}, '')`,
      // The address someone typed. It never tells them the main e-mail of the account.
      email: sql<string>`${email}::text`,
    })
    .from(authUser)
    .where(
      sql`(lower(${authUser.email}) = ${email} or ${authUser.id} = ${extraOwner}::uuid) and ${authUser.emailVerifiedAt} is not null`,
    );
  return row;
}

export function displayName(member: { name: string; email: string }) {
  return member.name.trim() || member.email;
}
