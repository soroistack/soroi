import type { Answer } from "~/features/personal/server/requests";
import type { Actor } from "~/platform/actor";
import type { Db, DbOrTx } from "~/platform/db";
import { TRPCError } from "@trpc/server";
import { and, desc, eq, inArray, isNull } from "drizzle-orm";
import { channel, channelMember } from "~/features/channels/server/schema";
import {
  audienceOf,
  maxSeq,
  readableChannel,
} from "~/features/channels/server/service";
import { attachment } from "~/features/files/server/schema";
import { removeFiles } from "~/features/files/server/storage";
import { authUser } from "~/features/members/server/auth-tables";
import { personalPeople } from "~/features/members/server/members";
import { block, isBlocked } from "~/features/personal/server/blocks";
import { contactIds } from "~/features/personal/server/chats";
import { personalInvite } from "~/features/personal/server/schema";

export const MAX_GROUP = 20;
export const MAX_GROUP_NAME = 80;

const badRequest = (message: string) =>
  new TRPCError({ code: "BAD_REQUEST", message });

function cleanName(input: string) {
  const name = input.trim();
  if (!name) throw badRequest("Give the group a name.");
  return name;
}

/** The group, for a person in it. The lock makes invites, joins and leaves of one group wait for each other. */
async function lockGroup(tx: DbOrTx, actor: Actor, channelId: string) {
  // First the lock, then the check: the person may be leaving in another tab.
  await tx
    .select({ id: channel.id })
    .from(channel)
    .where(
      and(
        eq(channel.id, channelId),
        eq(channel.workspaceId, actor.workspaceId),
      ),
    )
    .for("update");
  const { channel: row } = await readableChannel(tx, actor, channelId);
  if (row.kind !== "group") throw badRequest("This is not a group.");
  return row;
}

// Only people who accepted a chat with the person can be invited. They still accept the group first.
async function addInvites(
  tx: DbOrTx,
  actor: Actor,
  channelId: string,
  userIds: string[],
) {
  const wanted = [...new Set(userIds)];
  const contacts = await contactIds(tx, actor);
  if (!wanted.every((id) => contacts.includes(id)))
    throw badRequest("You can invite only people you have a chat with.");
  const members = await tx
    .select({ id: channelMember.userId })
    .from(channelMember)
    .where(eq(channelMember.channelId, channelId));
  const invited = await tx
    .select({ id: personalInvite.userId })
    .from(personalInvite)
    .where(eq(personalInvite.channelId, channelId));
  const there = new Set([...members, ...invited].map((row) => row.id));
  const added = wanted.filter((id) => !there.has(id));
  if (there.size + added.length > MAX_GROUP)
    throw badRequest(
      `A group can have up to ${MAX_GROUP} people, open invites included.`,
    );
  if (added.length)
    await tx
      .insert(personalInvite)
      .values(
        added.map((userId) => ({ channelId, userId, invitedBy: actor.userId })),
      );
  return added;
}

export async function createGroup(
  db: Db,
  actor: Actor,
  input: { id?: string; name: string; userIds: string[] },
) {
  const name = cleanName(input.name);
  if (!input.userIds.length) throw badRequest("Pick at least one person.");
  return db.transaction(async (tx) => {
    const [row] = await tx
      .insert(channel)
      .values({
        id: input.id,
        workspaceId: actor.workspaceId,
        kind: "group",
        name,
        createdBy: actor.userId,
      })
      .onConflictDoNothing({ target: channel.id })
      .returning();
    if (!row) {
      const earlier = await lockGroup(tx, actor, input.id!);
      return { id: earlier.id, invited: [] };
    }
    await tx
      .insert(channelMember)
      .values({ channelId: row.id, userId: actor.userId });
    const invited = await addInvites(tx, actor, row.id, input.userIds);
    return { id: row.id, invited };
  });
}

export async function inviteToGroup(
  db: Db,
  actor: Actor,
  input: { channelId: string; userIds: string[] },
) {
  return db.transaction(async (tx) => {
    const row = await lockGroup(tx, actor, input.channelId);
    return addInvites(tx, actor, row.id, input.userIds);
  });
}

/** The people of a group, and the person's own open invites. Others do not see who has not said yes. */
export async function groupPeople(db: DbOrTx, actor: Actor, channelId: string) {
  const { channel: row } = await readableChannel(db, actor, channelId);
  const invited = await db
    .select({ id: personalInvite.userId })
    .from(personalInvite)
    .where(
      and(
        eq(personalInvite.channelId, row.id),
        eq(personalInvite.invitedBy, actor.userId),
      ),
    );
  return {
    members: await personalPeople(db, (await audienceOf(db, row)) ?? []),
    invited: await personalPeople(
      db,
      invited.map((item) => item.id),
    ),
  };
}

export async function renameGroup(
  db: Db,
  actor: Actor,
  input: { channelId: string; name: string },
) {
  const name = cleanName(input.name);
  return db.transaction(async (tx) => {
    const row = await lockGroup(tx, actor, input.channelId);
    await tx.update(channel).set({ name }).where(eq(channel.id, row.id));
    return row;
  });
}

/** Leaves a group. When the last person leaves, the group and its files are deleted. */
export async function leaveGroup(db: Db, actor: Actor, channelId: string) {
  const left = await db.transaction(async (tx) => {
    const row = await lockGroup(tx, actor, channelId);
    await tx
      .delete(channelMember)
      .where(
        and(
          eq(channelMember.channelId, row.id),
          eq(channelMember.userId, actor.userId),
        ),
      );
    // An invite from someone who is gone would open the group to a person nobody there asked.
    await tx
      .delete(personalInvite)
      .where(
        and(
          eq(personalInvite.channelId, row.id),
          eq(personalInvite.invitedBy, actor.userId),
        ),
      );
    const rest = (await audienceOf(tx, row))!;
    if (rest.length) return { rest, files: [] };
    const files = await tx
      .select({ id: attachment.id })
      .from(attachment)
      .where(eq(attachment.channelId, row.id));
    await tx.delete(channel).where(eq(channel.id, row.id));
    return { rest, files };
  });
  await removeFiles(left.files.map((file) => file.id));
  return left.rest;
}

async function openInvites(db: DbOrTx, actor: Actor, channelId?: string) {
  const rows = await db
    .select({
      channelId: channel.id,
      name: channel.name,
      invitedBy: personalInvite.invitedBy,
      createdAt: personalInvite.createdAt,
    })
    .from(personalInvite)
    .innerJoin(channel, eq(channel.id, personalInvite.channelId))
    // An invite from a deleted account is closed.
    .innerJoin(authUser, eq(authUser.id, personalInvite.invitedBy))
    .where(
      and(
        eq(personalInvite.userId, actor.userId),
        channelId ? eq(channel.id, channelId) : undefined,
        isNull(personalInvite.declinedAt),
      ),
    )
    .orderBy(desc(personalInvite.createdAt));
  const open = [];
  for (const row of rows)
    if (!(await isBlocked(db, actor.userId, row.invitedBy))) open.push(row);
  return open;
}

/** Groups that wait for the person's answer, with the people who are in them. */
export async function receivedInvites(db: DbOrTx, actor: Actor) {
  const rows = await openInvites(db, actor);
  if (!rows.length) return [];
  const members = await db
    .select({ channelId: channelMember.channelId, id: channelMember.userId })
    .from(channelMember)
    .where(
      inArray(
        channelMember.channelId,
        rows.map((row) => row.channelId),
      ),
    );
  const people = await personalPeople(db, [
    ...new Set(members.map((member) => member.id)),
  ]);
  return rows.map((row) => {
    const ids = members
      .filter((member) => member.channelId === row.channelId)
      .map((member) => member.id);
    return {
      channelId: row.channelId,
      name: row.name!,
      createdAt: row.createdAt,
      from: people.find((person) => person.userId === row.invitedBy)!,
      people: people.filter((person) => ids.includes(person.userId)),
    };
  });
}

/** Accepting puts the person in the group. Returns who hears about it. */
export async function answerInvite(
  db: Db,
  actor: Actor,
  input: { channelId: string; answer: Answer },
) {
  return db.transaction(async (tx) => {
    await tx
      .select({ id: channel.id })
      .from(channel)
      .where(eq(channel.id, input.channelId))
      .for("update");
    const [invite] = await openInvites(tx, actor, input.channelId);
    if (!invite)
      throw new TRPCError({
        code: "NOT_FOUND",
        message: "This invite is not open any more.",
      });
    const own = and(
      eq(personalInvite.channelId, invite.channelId),
      eq(personalInvite.userId, actor.userId),
    );
    if (input.answer !== "accept") {
      await tx
        .update(personalInvite)
        .set({ declinedAt: new Date() })
        .where(own);
      if (input.answer === "block") await block(tx, actor, invite.invitedBy);
      return [];
    }
    await tx.delete(personalInvite).where(own);
    await tx.insert(channelMember).values({
      channelId: invite.channelId,
      userId: actor.userId,
      lastReadSeq: await maxSeq(tx, invite.channelId),
    });
    const { channel: row } = await readableChannel(tx, actor, invite.channelId);
    return (await audienceOf(tx, row))!;
  });
}
