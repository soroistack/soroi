import type { MemberColorId } from "@soroi/suite/member-colors";
import type { channel } from "~/features/channels/server/schema";
import type { DbOrTx } from "~/platform/db";
// The subpath keeps the logo imports out of scripts that run in plain Node, like the seed.
import { assignMemberColors } from "@soroi/suite/member-colors";
import { PERSONAL_SPACE } from "@soroi/suite/personal-space";
import { and, asc, eq, inArray, sql } from "drizzle-orm";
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

/**
 * People as others see them in personal chats: the account's own name, never the name or e-mail of a workspace.
 * The e-mail stays empty, because a chat must not tell anyone's address.
 */
export async function personalPeople(
  db: DbOrTx,
  userIds: string[],
): Promise<Member[]> {
  if (!userIds.length) return [];
  const rows = await db
    .select({
      userId: authUser.id,
      name: sql<string>`coalesce(nullif(trim(${authUser.name}), ''), 'No name')`,
    })
    .from(authUser)
    .where(inArray(authUser.id, userIds))
    .orderBy(asc(sql`lower(${authUser.name})`), asc(authUser.id));
  return rows.map((row) => ({
    ...row,
    email: "",
    role: "member",
    // Coloured one by one, so a person has the same colour for everyone.
    color:
      assignMemberColors(PERSONAL_SPACE, [
        { userId: row.userId, color: null, joinedAt: new Date(0) },
      ]).get(row.userId) ?? null,
  }));
}

/** The people who can be named in a room. Null member ids: everyone in the workspace. */
export async function roomPeople(
  db: DbOrTx,
  room: Pick<typeof channel.$inferSelect, "workspaceId">,
  memberIds: string[] | null,
) {
  if (room.workspaceId === PERSONAL_SPACE)
    return personalPeople(db, memberIds ?? []);
  const members = await workspaceMembers(db, room.workspaceId);
  return memberIds
    ? members.filter((member) => memberIds.includes(member.userId))
    : members;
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
