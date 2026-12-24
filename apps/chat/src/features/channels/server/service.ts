import type { Actor } from "~/platform/actor";
import type { DbOrTx } from "~/platform/db";
import { TRPCError } from "@trpc/server";
import { and, asc, eq, inArray, isNull, sql } from "drizzle-orm";
import { normalizeChannelName } from "~/features/channels/channel-name";
import { channel, channelMember } from "~/features/channels/server/schema";
import { authMember } from "~/features/members/server/auth-tables";
import { memberRole } from "~/features/members/server/members";
import { message } from "~/features/messages/server/schema";
import { blockState } from "~/features/personal/server/blocks";

export type ChannelRow = typeof channel.$inferSelect;

export const DEFAULT_CHANNEL = "general";

function notFound(): never {
  throw new TRPCError({ code: "NOT_FOUND", message: "No such channel." });
}

export async function maxSeq(db: DbOrTx, channelId: string) {
  const [row] = await db
    .select({ seq: sql<number>`coalesce(max(${message.seq}), 0)::bigint` })
    .from(message)
    .where(eq(message.channelId, channelId));
  return Number(row?.seq ?? 0);
}

/**
 * The workspace's #general. Everyone is in it. A person who comes first sees no old messages as unread.
 * A channel named "general" made before becomes the default one.
 */
export async function ensureDefaultChannel(db: DbOrTx, actor: Actor) {
  const find = () =>
    db
      .select()
      .from(channel)
      .where(
        and(
          eq(channel.workspaceId, actor.workspaceId),
          eq(channel.isDefault, true),
        ),
      )
      .then((rows) => rows[0]);
  let found = await find();
  if (!found) {
    await db
      .insert(channel)
      .values({
        workspaceId: actor.workspaceId,
        kind: "channel",
        name: DEFAULT_CHANNEL,
        topic: "Everyone in the workspace.",
        isDefault: true,
        createdBy: actor.userId,
      })
      .onConflictDoNothing();
    found = await find();
  }
  if (!found) {
    await db
      .update(channel)
      .set({ isDefault: true, archivedAt: null })
      .where(
        and(
          eq(channel.workspaceId, actor.workspaceId),
          eq(channel.kind, "channel"),
          eq(channel.name, DEFAULT_CHANNEL),
        ),
      );
    found = await find();
  }
  if (!found) throw new Error("No default channel.");
  await db
    .insert(channelMember)
    .values({
      channelId: found.id,
      userId: actor.userId,
      lastReadSeq: await maxSeq(db, found.id),
    })
    .onConflictDoNothing();
  return found;
}

/** The channel if the person may read it: any channel of the workspace, or a direct message or group they are in. */
export async function readableChannel(
  db: DbOrTx,
  actor: Actor,
  channelId: string,
) {
  const [row] = await db
    .select({ channel, member: channelMember })
    .from(channel)
    .leftJoin(
      channelMember,
      and(
        eq(channelMember.channelId, channel.id),
        eq(channelMember.userId, actor.userId),
      ),
    )
    .where(
      and(
        eq(channel.id, channelId),
        eq(channel.workspaceId, actor.workspaceId),
      ),
    );
  if (!row) notFound();
  if (row.channel.kind !== "channel" && !row.member) notFound();
  return row;
}

/** Who may see events of a channel: the members of a direct message or group, else everyone in the workspace. */
export async function audienceOf(db: DbOrTx, row: ChannelRow) {
  if (row.kind === "channel") return null;
  return memberIdsOf(db, row.id);
}

async function memberIdsOf(db: DbOrTx, channelId: string) {
  const rows = await db
    .select({ userId: channelMember.userId })
    .from(channelMember)
    .where(eq(channelMember.channelId, channelId));
  return rows.map((row) => row.userId);
}

// The other people of a direct message or group. A note to yourself has only you.
function otherPeople(memberIds: string[], me: string) {
  const others = memberIds.filter((id) => id !== me);
  return others.length ? others : [me];
}

export function canManage(actor: Actor, row: ChannelRow) {
  return (
    row.kind === "channel" && (actor.isAdmin || row.createdBy === actor.userId)
  );
}

/** The channels and direct messages in the sidebar, with unread state. */
export async function sidebar(db: DbOrTx, actor: Actor) {
  await ensureDefaultChannel(db, actor);
  return joinedChannels(db, actor);
}

export type LastMessage = {
  authorId: string;
  body: string;
  createdAt: Date;
  fileName: string | null;
};

/** Everything the person is in, in their workspace or in the personal space. Groups come with the directs. */
export async function joinedChannels(db: DbOrTx, actor: Actor) {
  const me = actor.userId;
  const rows = await db
    .select({
      id: channel.id,
      kind: channel.kind,
      name: channel.name,
      isDefault: channel.isDefault,
      createdAt: channel.createdAt,
      lastMessageAt: channel.lastMessageAt,
      lastReadSeq: channelMember.lastReadSeq,
      unread: sql<boolean>`exists (
        select 1 from ${message} x
        where x.channel_id = ${channel.id} and x.parent_id is null and x.deleted_at is null
          and x.seq > ${channelMember.lastReadSeq} and x.author_id <> ${me})`,
      notices: sql<number>`(
        select count(*)::int from ${message} x
        where x.channel_id = ${channel.id} and x.deleted_at is null
          and x.seq > ${channelMember.lastReadSeq} and x.notify @> array[${me}]::uuid[])`,
    })
    .from(channel)
    .innerJoin(
      channelMember,
      and(
        eq(channelMember.channelId, channel.id),
        eq(channelMember.userId, me),
      ),
    )
    .where(
      and(
        eq(channel.workspaceId, actor.workspaceId),
        isNull(channel.archivedAt),
      ),
    )
    .orderBy(asc(channel.name));
  const directIds = rows
    .filter((row) => row.kind !== "channel")
    .map((row) => row.id);
  const people = directIds.length
    ? await db
        .select({
          channelId: channelMember.channelId,
          userId: channelMember.userId,
        })
        .from(channelMember)
        .where(inArray(channelMember.channelId, directIds))
    : [];
  const peopleOf = (channelId: string) =>
    otherPeople(
      people
        .filter((row) => row.channelId === channelId)
        .map((row) => row.userId),
      me,
    );
  const items = rows.map(({ lastReadSeq: _seq, ...row }) => ({
    ...row,
    unread: row.unread || row.notices > 0,
    people: row.kind === "channel" ? [] : peopleOf(row.id),
    // Only the list of personal chats shows it (`personalChats`).
    last: null as LastMessage | null,
  }));
  return {
    channels: items.filter((row) => row.kind === "channel"),
    directs: items
      .filter((row) => row.kind !== "channel")
      .sort(
        (a, b) =>
          (b.lastMessageAt?.getTime() ?? 0) - (a.lastMessageAt?.getTime() ?? 0),
      ),
  };
}

/** Every channel of the workspace, for the channel list. Direct messages are not in it. */
export async function browseChannels(db: DbOrTx, actor: Actor) {
  return db
    .select({
      id: channel.id,
      name: sql<string>`${channel.name}`,
      topic: channel.topic,
      isDefault: channel.isDefault,
      archivedAt: channel.archivedAt,
      lastMessageAt: channel.lastMessageAt,
      memberCount: sql<number>`(select count(*)::int from ${channelMember} m where m.channel_id = ${channel.id})`,
      joined: sql<boolean>`exists (select 1 from ${channelMember} m where m.channel_id = ${channel.id} and m.user_id = ${actor.userId})`,
    })
    .from(channel)
    .where(
      and(
        eq(channel.workspaceId, actor.workspaceId),
        eq(channel.kind, "channel"),
      ),
    )
    .orderBy(asc(channel.name));
}

/** One channel for its page. `lastReadSeq` places the "New" line. */
export async function getChannel(db: DbOrTx, actor: Actor, channelId: string) {
  const { channel: row, member } = await readableChannel(db, actor, channelId);
  const memberIds = row.kind === "channel" ? [] : await memberIdsOf(db, row.id);
  return {
    id: row.id,
    kind: row.kind,
    name: row.name,
    topic: row.topic,
    isDefault: row.isDefault,
    archivedAt: row.archivedAt,
    createdBy: row.createdBy,
    joined: Boolean(member),
    lastReadSeq: member?.lastReadSeq ?? 0,
    people: row.kind === "channel" ? [] : otherPeople(memberIds, actor.userId),
    canManage: canManage(actor, row),
    blocked: await blockState(db, actor, row),
  };
}

function cleanName(input: string) {
  const name = normalizeChannelName(input);
  if (!name)
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: "Give the channel a name with letters or numbers.",
    });
  return name;
}

async function nameTaken(
  db: DbOrTx,
  actor: Actor,
  name: string,
  except?: string,
) {
  const [row] = await db
    .select({ id: channel.id })
    .from(channel)
    .where(
      and(
        eq(channel.workspaceId, actor.workspaceId),
        eq(channel.kind, "channel"),
        eq(channel.name, name),
      ),
    );
  return Boolean(row && row.id !== except);
}

export async function createChannel(
  db: DbOrTx,
  actor: Actor,
  input: { name: string; topic?: string },
) {
  const name = cleanName(input.name);
  if (await nameTaken(db, actor, name))
    throw new TRPCError({
      code: "CONFLICT",
      message: `#${name} exists already.`,
    });
  const [row] = await db
    .insert(channel)
    .values({
      workspaceId: actor.workspaceId,
      kind: "channel",
      name,
      topic: input.topic?.trim() ?? "",
      createdBy: actor.userId,
    })
    .returning();
  await db
    .insert(channelMember)
    .values({ channelId: row!.id, userId: actor.userId });
  return row!;
}

export async function updateChannel(
  db: DbOrTx,
  actor: Actor,
  channelId: string,
  input: { name?: string; topic?: string; archived?: boolean },
) {
  const { channel: row } = await readableChannel(db, actor, channelId);
  if (!canManage(actor, row))
    throw new TRPCError({
      code: "FORBIDDEN",
      message:
        "Only the person who made the channel, owners and admins can change it.",
    });
  if (row.isDefault && input.archived)
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: "#general cannot be archived.",
    });
  const name = input.name === undefined ? undefined : cleanName(input.name);
  if (name && (await nameTaken(db, actor, name, row.id)))
    throw new TRPCError({
      code: "CONFLICT",
      message: `#${name} exists already.`,
    });
  const [updated] = await db
    .update(channel)
    .set({
      name,
      topic: input.topic?.trim(),
      archivedAt:
        input.archived === undefined
          ? undefined
          : input.archived
            ? (row.archivedAt ?? new Date())
            : null,
    })
    .where(eq(channel.id, row.id))
    .returning();
  return updated!;
}

export async function joinChannel(db: DbOrTx, actor: Actor, channelId: string) {
  const { channel: row, member } = await readableChannel(db, actor, channelId);
  if (row.archivedAt)
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: "The channel is archived.",
    });
  if (!member)
    await db
      .insert(channelMember)
      .values({
        channelId: row.id,
        userId: actor.userId,
        lastReadSeq: await maxSeq(db, row.id),
      })
      .onConflictDoNothing();
  return row;
}

export async function leaveChannel(
  db: DbOrTx,
  actor: Actor,
  channelId: string,
) {
  const { channel: row } = await readableChannel(db, actor, channelId);
  if (row.kind === "direct" || row.isDefault)
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: row.isDefault
        ? "Everyone stays in #general."
        : "A direct message cannot be left.",
    });
  await db
    .delete(channelMember)
    .where(
      and(
        eq(channelMember.channelId, row.id),
        eq(channelMember.userId, actor.userId),
      ),
    );
  return row;
}

/** The direct message with one person, made on first use. A person may also write to themselves. */
export async function openDirect(db: DbOrTx, actor: Actor, userId: string) {
  if (
    userId !== actor.userId &&
    !(await memberRole(db, actor.workspaceId, userId))
  )
    throw new TRPCError({
      code: "NOT_FOUND",
      message: "No such person in the workspace.",
    });
  return ensureDirect(db, actor, userId);
}

/** Finds or makes the direct message. The caller has checked that the two may write to each other. */
export async function ensureDirect(db: DbOrTx, actor: Actor, userId: string) {
  const ids = [...new Set([actor.userId, userId])].sort();
  const directKey = ids.join(":");
  const find = () =>
    db
      .select()
      .from(channel)
      .where(
        and(
          eq(channel.workspaceId, actor.workspaceId),
          eq(channel.kind, "direct"),
          eq(channel.directKey, directKey),
        ),
      )
      .then((rows) => rows[0]);
  const existing = await find();
  if (existing) return existing;
  await db
    .insert(channel)
    .values({
      workspaceId: actor.workspaceId,
      kind: "direct",
      directKey,
      createdBy: actor.userId,
    })
    .onConflictDoNothing();
  const row = (await find())!;
  await db
    .insert(channelMember)
    .values(ids.map((id) => ({ channelId: row.id, userId: id })))
    .onConflictDoNothing();
  return row;
}

/** Moves the read line forward. It never moves back, so an old tab cannot mark new messages unread. */
export async function markRead(
  db: DbOrTx,
  actor: Actor,
  channelId: string,
  seq: number,
) {
  await readableChannel(db, actor, channelId);
  await db
    .update(channelMember)
    .set({ lastReadSeq: sql`greatest(${channelMember.lastReadSeq}, ${seq})` })
    .where(
      and(
        eq(channelMember.channelId, channelId),
        eq(channelMember.userId, actor.userId),
        sql`${channelMember.lastReadSeq} < ${seq}`,
      ),
    );
}

/** How many conversations per workspace have messages the person has not read, in every workspace they are in. */
export async function unreadChannelCounts(db: DbOrTx, userId: string) {
  const rows = await db
    .select({
      workspaceId: channel.workspaceId,
      unread: sql<number>`count(*)::int`,
    })
    .from(channel)
    .innerJoin(
      channelMember,
      and(
        eq(channelMember.channelId, channel.id),
        eq(channelMember.userId, userId),
      ),
    )
    .where(
      and(
        inArray(
          channel.workspaceId,
          db
            .select({ id: authMember.workspaceId })
            .from(authMember)
            .where(eq(authMember.userId, userId)),
        ),
        isNull(channel.archivedAt),
        sql`exists (
          select 1 from ${message} x
          where x.channel_id = ${channel.id} and x.parent_id is null and x.deleted_at is null
            and x.seq > ${channelMember.lastReadSeq} and x.author_id <> ${userId})`,
      ),
    )
    .groupBy(channel.workspaceId);
  return Object.fromEntries(
    rows.map((row) => [row.workspaceId, row.unread]),
  ) as Record<string, number>;
}
