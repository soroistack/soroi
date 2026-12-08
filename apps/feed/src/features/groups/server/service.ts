import { randomBytes } from "node:crypto";
import type { Actor } from "~/features/groups/server/access";
import type { DbOrTx } from "~/platform/db";
import { and, asc, desc, eq, inArray, isNotNull, max, sql } from "drizzle-orm";
import {
  badRequest,
  forbidden,
  inYourGroups,
  notFound,
  requireGroup,
  requireOwner,
} from "~/features/groups/server/access";
import { group, member } from "~/features/groups/server/schema";
import { authUser } from "~/features/members/server/auth-tables";
import { displayName, knowsPerson } from "~/features/members/server/members";
import { post, postGroup } from "~/features/posts/server/schema";

export const MAX_MEMBERS = 100;

export function newInviteToken() {
  return randomBytes(18).toString("base64url");
}

function cleanGroupName(name: string) {
  const value = name.trim().replace(/\s+/g, " ").slice(0, 80);
  if (!value) throw badRequest("Give the group a name.");
  return value;
}

export async function touchGroup(db: DbOrTx, groupId: string) {
  await db
    .update(group)
    .set({ updatedAt: new Date() })
    .where(eq(group.id, groupId));
}

// Every group of the viewer, the one with the newest post first.
export async function listGroups(db: DbOrTx, actor: Actor) {
  const rows = await db
    .select({
      id: group.id,
      name: group.name,
      updatedAt: group.updatedAt,
      role: member.role,
    })
    .from(group)
    .innerJoin(
      member,
      and(eq(member.groupId, group.id), eq(member.userId, actor.userId)),
    )
    .orderBy(desc(group.updatedAt), asc(group.name));
  if (!rows.length) return [];
  const ids = rows.map((row) => row.id);
  const counts = await db
    .select({
      groupId: member.groupId,
      n: sql<number>`count(*)::int`,
    })
    .from(member)
    .where(and(inArray(member.groupId, ids), isNotNull(member.userId)))
    .groupBy(member.groupId);
  const last = await db
    .select({ groupId: postGroup.groupId, at: max(post.createdAt) })
    .from(postGroup)
    .innerJoin(post, eq(post.id, postGroup.postId))
    .where(inArray(postGroup.groupId, ids))
    .groupBy(postGroup.groupId);
  // The groups of the viewer's newest post. The composer picks them again.
  const [newest] = await db
    .select({ id: post.id })
    .from(post)
    .where(eq(post.authorId, actor.userId))
    .orderBy(desc(post.createdAt))
    .limit(1);
  const lastUsed = new Set(
    newest
      ? (
          await db
            .select({ groupId: postGroup.groupId })
            .from(postGroup)
            .where(eq(postGroup.postId, newest.id))
        ).map((row) => row.groupId)
      : [],
  );
  const countOf = new Map(counts.map((row) => [row.groupId, row.n]));
  const lastOf = new Map(last.map((row) => [row.groupId, row.at]));
  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    role: row.role,
    memberCount: countOf.get(row.id) ?? 0,
    lastPostAt: lastOf.get(row.id) ?? null,
    lastUsed: lastUsed.has(row.id),
  }));
}

// One group with its members and waiting invites, for its settings page.
export async function getGroup(db: DbOrTx, actor: Actor, groupId: string) {
  const found = await requireGroup(db, actor, groupId);
  const rows = await db
    .select({
      id: member.id,
      userId: member.userId,
      email: member.email,
      role: member.role,
      addedBy: member.addedBy,
      createdAt: member.createdAt,
      name: authUser.name,
      accountEmail: authUser.email,
    })
    .from(member)
    .leftJoin(authUser, eq(authUser.id, member.userId))
    .where(eq(member.groupId, groupId))
    .orderBy(asc(member.createdAt));
  const isOwner = found.role === "owner";
  return {
    id: found.id,
    name: found.name,
    role: found.role,
    // Only the owner hands out the link, so a removed friend cannot be let back in by mistake.
    inviteToken: isOwner ? found.inviteToken : null,
    members: rows
      .filter((row) => row.userId)
      .map((row) => ({
        id: row.id,
        userId: row.userId!,
        name: displayName({
          name: row.name,
          email: row.accountEmail ?? "",
        }),
        role: row.role,
        isYou: row.userId === actor.userId,
      })),
    invites: rows
      .filter((row) => !row.userId && row.email)
      .map((row) => ({
        id: row.id,
        email: row.email!,
        canCancel: isOwner || row.addedBy === actor.userId,
      })),
  };
}

export async function createGroup(
  db: DbOrTx,
  actor: Actor,
  input: { name: string; userIds?: string[] },
) {
  const name = cleanGroupName(input.name);
  const others = [...new Set(input.userIds ?? [])].filter(
    (id) => id !== actor.userId,
  );
  if (others.length + 1 > MAX_MEMBERS)
    throw badRequest(`A group has at most ${MAX_MEMBERS} members.`);
  for (const userId of others)
    if (!(await knowsPerson(db, actor.userId, userId)))
      throw badRequest("Invite that person by e-mail or with the link.");
  return db.transaction(async (tx) => {
    const [made] = await tx
      .insert(group)
      .values({ name, createdBy: actor.userId, inviteToken: newInviteToken() })
      .returning({ id: group.id });
    await tx.insert(member).values([
      { groupId: made!.id, userId: actor.userId, role: "owner" as const },
      ...others.map((userId) => ({
        groupId: made!.id,
        userId,
        addedBy: actor.userId,
      })),
    ]);
    return made!;
  });
}

export async function renameGroup(
  db: DbOrTx,
  actor: Actor,
  groupId: string,
  name: string,
) {
  await requireOwner(db, actor, groupId);
  await db
    .update(group)
    .set({ name: cleanGroupName(name), updatedAt: new Date() })
    .where(eq(group.id, groupId));
}

// The posts stay for the people in their other groups. A post left in no group goes too.
export async function deleteGroup(db: DbOrTx, actor: Actor, groupId: string) {
  await requireOwner(db, actor, groupId);
  await db.transaction(async (tx) => {
    const posts = await tx
      .select({ id: postGroup.postId })
      .from(postGroup)
      .where(eq(postGroup.groupId, groupId));
    await tx.delete(group).where(eq(group.id, groupId));
    if (posts.length)
      await tx.delete(post).where(
        and(
          inArray(
            post.id,
            posts.map((row) => row.id),
          ),
          sql`not exists (select 1 from ${postGroup} where ${postGroup.postId} = ${post.id})`,
        ),
      );
  });
}

export async function checkRoom(db: DbOrTx, groupId: string) {
  const [count] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(member)
    .where(eq(member.groupId, groupId));
  if ((count?.n ?? 0) >= MAX_MEMBERS)
    throw badRequest(`A group has at most ${MAX_MEMBERS} members.`);
}

async function isMember(db: DbOrTx, groupId: string, userId: string) {
  const [row] = await db
    .select({ id: member.id })
    .from(member)
    .where(and(eq(member.groupId, groupId), eq(member.userId, userId)));
  return row !== undefined;
}

// Any member adds people they know. Others join by e-mail or with the link.
export async function addMember(
  db: DbOrTx,
  actor: Actor,
  groupId: string,
  userId: string,
  options: { byEmail?: boolean } = {},
) {
  await requireGroup(db, actor, groupId);
  if (!options.byEmail && !(await knowsPerson(db, actor.userId, userId)))
    throw badRequest("Invite that person by e-mail or with the link.");
  if (await isMember(db, groupId, userId))
    throw badRequest("That person is already in the group.");
  await checkRoom(db, groupId);
  await db.insert(member).values({ groupId, userId, addedBy: actor.userId });
  await touchGroup(db, groupId);
}

// Only the owner removes others. Everyone leaves with leaveGroup.
export async function removeMember(db: DbOrTx, actor: Actor, memberId: string) {
  const [row] = await db
    .select()
    .from(member)
    .where(and(eq(member.id, memberId), inYourGroups(member.groupId, actor)));
  if (!row) throw notFound("Member");
  if (row.userId === actor.userId) throw badRequest("Leave the group instead.");
  const mine = await requireGroup(db, actor, row.groupId);
  // A waiting invite can also go by the person who sent it.
  const allowed =
    mine.role === "owner" || (!row.userId && row.addedBy === actor.userId);
  if (!allowed) throw forbidden("Only the owner of the group can do that.");
  await db.delete(member).where(eq(member.id, memberId));
}

// The oldest member takes over from an owner who leaves. The last one out deletes the group.
export async function leaveGroup(db: DbOrTx, actor: Actor, groupId: string) {
  const found = await requireGroup(db, actor, groupId);
  await db.transaction(async (tx) => {
    await tx
      .delete(member)
      .where(and(eq(member.groupId, groupId), eq(member.userId, actor.userId)));
    const [next] = await tx
      .select({ id: member.id })
      .from(member)
      .where(and(eq(member.groupId, groupId), isNotNull(member.userId)))
      .orderBy(asc(member.createdAt))
      .limit(1);
    if (!next) {
      await tx.delete(group).where(eq(group.id, groupId));
      return;
    }
    if (found.role === "owner")
      await tx
        .update(member)
        .set({ role: "owner" })
        .where(eq(member.id, next.id));
  });
}

export async function resetInviteLink(
  db: DbOrTx,
  actor: Actor,
  groupId: string,
) {
  await requireOwner(db, actor, groupId);
  const inviteToken = newInviteToken();
  await db.update(group).set({ inviteToken }).where(eq(group.id, groupId));
  return { inviteToken };
}

// The join page shows the group name and who is in it before the visitor joins.
export async function previewInvite(db: DbOrTx, actor: Actor, token: string) {
  const [found] = await db
    .select({ id: group.id, name: group.name })
    .from(group)
    .where(eq(group.inviteToken, token));
  if (!found) throw notFound("Invite");
  const people = await db
    .select({ name: authUser.name, email: authUser.email })
    .from(member)
    .innerJoin(authUser, eq(authUser.id, member.userId))
    .where(eq(member.groupId, found.id))
    .orderBy(asc(member.createdAt))
    .limit(6);
  const [count] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(member)
    .where(and(eq(member.groupId, found.id), isNotNull(member.userId)));
  return {
    groupId: found.id,
    name: found.name,
    people: people.map((row) => displayName(row)),
    memberCount: count?.n ?? 0,
    isMember: await isMember(db, found.id, actor.userId),
  };
}

export async function joinByInvite(db: DbOrTx, actor: Actor, token: string) {
  const [found] = await db
    .select({ id: group.id })
    .from(group)
    .where(eq(group.inviteToken, token));
  if (!found) throw notFound("Invite");
  if (await isMember(db, found.id, actor.userId)) return { groupId: found.id };
  await checkRoom(db, found.id);
  await db.insert(member).values({ groupId: found.id, userId: actor.userId });
  await touchGroup(db, found.id);
  return { groupId: found.id };
}
