import type { DbOrTx } from "~/platform/db";
import { findExtraEmailOwner } from "@soroi/suite/extra-emails";
import { asc, eq, sql } from "drizzle-orm";
import { authUser } from "~/features/members/server/auth-tables";
import { pool } from "~/platform/db";

export type Member = { userId: string; name: string; email: string };

// Read from the tables, not from the session API, so MCP and phone calls without a session can use it too.
// People the person knows: everyone in one of their workspaces, or who joined one of their groups here.
function knownIds(userId: string) {
  return sql`(
    select m.user_id from auth.members m
    where m.workspace_id in (select workspace_id from auth.members where user_id = ${userId})
    union
    select p.user_id from split.person p
    where p.user_id is not null
      and (p.email is null or p.user_id = ${userId})
      and p.group_id in (select group_id from split.person where user_id = ${userId})
  )`;
}

// The e-mail a person picked for a workspace they share with the viewer, or their main one.
// The viewer keeps the main one: the phone app finds its own person by it.
function emailShownTo(userId: string) {
  return sql<string>`coalesce((
    select to_jsonb(m)->>'email' from auth.members m
    where m.user_id = ${authUser.id} and m.user_id <> ${userId}
      and to_jsonb(m)->>'email' is not null
      and m.workspace_id in (select workspace_id from auth.members where user_id = ${userId})
    order by m.created_at limit 1
  ), ${authUser.email})`;
}

// The people a group can link directly. Anyone else joins by e-mail.
export function peopleKnownTo(db: DbOrTx, userId: string): Promise<Member[]> {
  return db
    .select({
      userId: authUser.id,
      name: sql<string>`coalesce(${authUser.name}, '')`,
      email: emailShownTo(userId),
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

// An account with this e-mail, main or extra, that has proved it owns the address.
export async function verifiedUser(db: DbOrTx, email: string) {
  const extraOwner = await findExtraEmailOwner(pool, email);
  const [row] = await db
    .select({
      userId: authUser.id,
      name: sql<string>`coalesce(${authUser.name}, '')`,
    })
    .from(authUser)
    .where(
      extraOwner
        ? eq(authUser.id, extraOwner)
        : sql`lower(${authUser.email}) = ${email} and ${authUser.emailVerifiedAt} is not null`,
    );
  return row && { ...row, email };
}

export function displayName(member: { name: string; email: string }) {
  return member.name.trim() || member.email;
}
