import type { CallView } from "~/features/calls/server/views";
import type { Actor } from "~/platform/actor";
import type { Db, DbOrTx } from "~/platform/db";
import { PERSONAL_SPACE } from "@soroi/suite/personal-space";
import { TRPCError } from "@trpc/server";
import { and, asc, desc, eq, inArray, isNull, lt, sql } from "drizzle-orm";
import { queueBridgeJobs, wakeBridges } from "~/features/bridges/server/jobs";
import { call } from "~/features/calls/server/schema";
import { callsOfMessages } from "~/features/calls/server/views";
import { channel, channelMember } from "~/features/channels/server/schema";
import {
  audienceOf,
  joinChannel,
  readableChannel,
} from "~/features/channels/server/service";
import { attachment } from "~/features/files/server/schema";
import { removeFiles } from "~/features/files/server/storage";
import { publish } from "~/features/live/server/live-bus";
import { roomPeople } from "~/features/members/server/members";
import { encodeMentions, mentionedIds } from "~/features/messages/mentions";
import { message } from "~/features/messages/server/schema";
import { blockersOf, refuseBlocked } from "~/features/personal/server/blocks";
import { notifyPhones } from "~/features/push/server/service";
import { queueMessageEvent } from "~/features/webhooks/server/service";
import { wakeDeliveries } from "~/features/webhooks/server/worker";

export const MAX_BODY = 8000;
export const PAGE_SIZE = 50;
const MAX_REPLIES = 1000;

type MessageRow = typeof message.$inferSelect;

export type AttachmentView = {
  id: string;
  name: string;
  type: string;
  size: number;
  width: number | null;
  height: number | null;
};

/** The message that a message in a personal chat answers. */
export type ReplyView = {
  id: string;
  authorId: string;
  body: string;
  fileName: string | null;
  deleted: boolean;
};

function view(
  row: MessageRow,
  files: AttachmentView[],
  call: CallView | null,
  replyTo: ReplyView | null,
) {
  const deleted = Boolean(row.deletedAt);
  return {
    id: row.id,
    seq: row.seq,
    channelId: row.channelId,
    parentId: row.parentId,
    authorId: row.authorId,
    body: deleted ? "" : row.body,
    createdAt: row.createdAt,
    editedAt: row.editedAt,
    deleted,
    replyCount: row.replyCount,
    lastReplySeq: row.lastReplySeq,
    lastReplyAt: row.lastReplyAt,
    via: row.via,
    botName: row.botName,
    botIconUrl: row.botIconUrl,
    reactions: deleted ? [] : row.reactions,
    attachments: deleted ? [] : files,
    call,
    replyTo,
  };
}

export type MessageView = ReturnType<typeof view>;

// The nested eq keeps the table names. A bare `message.id` here loses its table and matches the file's own id.
export const firstFileName = sql<string | null>`(
  select name from ${attachment}
  where ${eq(attachment.messageId, message.id)} order by created_at limit 1)`;

async function quotedMessages(db: DbOrTx, rows: MessageRow[]) {
  const ids = rows.flatMap((row) => (row.replyToId ? [row.replyToId] : []));
  if (!ids.length) return new Map<string, ReplyView>();
  const quoted = await db
    .select({
      id: message.id,
      authorId: message.authorId,
      body: message.body,
      deleted: sql<boolean>`${message.deletedAt} is not null`,
      fileName: firstFileName,
    })
    .from(message)
    .where(inArray(message.id, ids));
  return new Map(quoted.map((row) => [row.id, row]));
}

async function viewsOf(db: DbOrTx, actor: Actor, rows: MessageRow[]) {
  const ids = rows.map((row) => row.id);
  const calls = await callsOfMessages(db, actor, ids);
  const quoted = await quotedMessages(db, rows);
  const files = ids.length
    ? await db
        .select({
          id: attachment.id,
          messageId: attachment.messageId,
          name: attachment.name,
          type: attachment.type,
          size: attachment.size,
          width: attachment.width,
          height: attachment.height,
        })
        .from(attachment)
        .where(inArray(attachment.messageId, ids))
        .orderBy(asc(attachment.createdAt))
    : [];
  return rows.map((row) =>
    view(
      row,
      files
        .filter((file) => file.messageId === row.id)
        .map(({ messageId: _messageId, ...file }) => file),
      calls.get(row.id) ?? null,
      quoted.get(row.replyToId ?? "") ?? null,
    ),
  );
}

/**
 * Messages in the channel itself, newest page first, each page in reading order.
 * A deleted message stays as a placeholder while it has replies.
 */
export async function listMessages(
  db: DbOrTx,
  actor: Actor,
  input: { channelId: string; cursor?: number | null; limit?: number },
) {
  await readableChannel(db, actor, input.channelId);
  const limit = input.limit ?? PAGE_SIZE;
  const rows = await db
    .select()
    .from(message)
    .where(
      and(
        eq(message.channelId, input.channelId),
        isNull(message.parentId),
        sql`(${message.deletedAt} is null or ${message.replyCount} > 0)`,
        input.cursor ? lt(message.seq, input.cursor) : undefined,
      ),
    )
    .orderBy(desc(message.seq))
    .limit(limit + 1);
  const page = rows.slice(0, limit).reverse();
  return {
    messages: await viewsOf(db, actor, page),
    // The seq to read older messages from, or null at the start of the channel.
    olderCursor: rows.length > limit ? (page[0]?.seq ?? null) : null,
  };
}

export async function findMessage(db: DbOrTx, actor: Actor, messageId: string) {
  const [row] = await db
    .select()
    .from(message)
    .where(
      and(
        eq(message.id, messageId),
        eq(message.workspaceId, actor.workspaceId),
      ),
    );
  if (!row)
    throw new TRPCError({ code: "NOT_FOUND", message: "No such message." });
  await readableChannel(db, actor, row.channelId);
  return row;
}

/** A thread: its first message and every reply in order. */
export async function getThread(db: DbOrTx, actor: Actor, rootId: string) {
  const root = await findMessage(db, actor, rootId);
  if (root.parentId)
    throw new TRPCError({ code: "NOT_FOUND", message: "No such thread." });
  const replies = await db
    .select()
    .from(message)
    .where(and(eq(message.parentId, root.id), isNull(message.deletedAt)))
    .orderBy(asc(message.seq))
    .limit(MAX_REPLIES);
  const [rootView, ...replyViews] = await viewsOf(db, actor, [
    root,
    ...replies,
  ]);
  return { root: rootView!, replies: replyViews };
}

/** One message with the replies around it, for links from Activity and MCP. */
export async function getMessage(db: DbOrTx, actor: Actor, messageId: string) {
  const row = await findMessage(db, actor, messageId);
  return (await viewsOf(db, actor, [row]))[0]!;
}

async function threadPeople(db: DbOrTx, root: MessageRow) {
  const rows = await db
    .selectDistinct({ authorId: message.authorId })
    .from(message)
    .where(and(eq(message.parentId, root.id), isNull(message.deletedAt)));
  return [root.authorId, ...rows.map((row) => row.authorId)];
}

export type SendInput = {
  id?: string;
  channelId: string;
  parentId?: string | null;
  /** The message this one answers. Personal chats have this in place of threads. */
  replyToId?: string | null;
  body: string;
  attachmentIds?: string[];
  via?: string | null;
  /** The call on Soroi Meet that this message is the card of. */
  call?: { meetId: string; code: string; title: string };
};

/**
 * Sends a message. Sending to a channel joins it. A resent id returns the stored message and changes nothing,
 * so an app may retry after a lost answer.
 */
export async function sendMessage(db: Db, actor: Actor, input: SendInput) {
  const text = input.body.trim();
  const attachmentIds = [...new Set(input.attachmentIds ?? [])];
  if (!text && !attachmentIds.length)
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: "Write a message first.",
    });
  if (text.length > MAX_BODY)
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: `A message can have up to ${MAX_BODY} characters.`,
    });

  const { channel: room, member } = await readableChannel(
    db,
    actor,
    input.channelId,
  );
  if (input.id) {
    const [existing] = await db
      .select()
      .from(message)
      .where(eq(message.id, input.id));
    if (existing) {
      if (
        existing.authorId !== actor.userId ||
        existing.channelId !== input.channelId
      )
        throw new TRPCError({
          code: "CONFLICT",
          message: "This message id is taken.",
        });
      return (await viewsOf(db, actor, [existing]))[0]!;
    }
  }

  await refuseBlocked(db, actor, room);
  if (room.archivedAt)
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: "The channel is archived.",
    });
  if (!member) await joinChannel(db, actor, room.id);

  const personal = room.workspaceId === PERSONAL_SPACE;
  if (personal ? input.parentId : input.replyToId)
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: "You cannot answer like this here.",
    });

  let root: MessageRow | null = null;
  if (input.parentId) {
    const [found] = await db
      .select()
      .from(message)
      .where(
        and(eq(message.id, input.parentId), eq(message.channelId, room.id)),
      );
    if (!found || found.parentId || found.deletedAt)
      throw new TRPCError({ code: "NOT_FOUND", message: "No such thread." });
    root = found;
  }

  if (input.replyToId) {
    const [found] = await db
      .select({ id: message.id })
      .from(message)
      .where(
        and(
          eq(message.id, input.replyToId),
          eq(message.channelId, room.id),
          isNull(message.deletedAt),
        ),
      );
    if (!found)
      throw new TRPCError({
        code: "NOT_FOUND",
        message: "The message you answer is not there any more.",
      });
  }

  // In a direct message or group only its people can be mentioned: nobody else may read it.
  const audience = await audienceOf(db, room);
  const people = await roomPeople(db, room, audience);
  const body = encodeMentions(text, people);
  const mentions = mentionedIds(body).filter((id) =>
    people.some((person) => person.userId === id),
  );
  const notify = new Set([
    ...mentions,
    ...(audience ?? []),
    ...(root ? await threadPeople(db, root) : []),
  ]);
  notify.delete(actor.userId);
  if (room.kind === "group") {
    // Someone who blocked the author gets no notice.
    for (const id of await blockersOf(db, actor.userId, audience!))
      notify.delete(id);
  }

  let queued = 0;
  let bridged = 0;
  const saved = await db.transaction(async (tx) => {
    const [row] = await tx
      .insert(message)
      .values({
        id: input.id,
        workspaceId: actor.workspaceId,
        channelId: room.id,
        parentId: root?.id ?? null,
        replyToId: input.replyToId ?? null,
        authorId: actor.userId,
        body,
        mentions,
        notify: [...notify],
        via: input.via ?? null,
      })
      .returning();
    if (attachmentIds.length)
      await tx
        .update(attachment)
        .set({ messageId: row!.id })
        .where(
          and(
            inArray(attachment.id, attachmentIds),
            eq(attachment.uploaderId, actor.userId),
            eq(attachment.channelId, room.id),
            isNull(attachment.messageId),
          ),
        );
    if (input.call)
      await tx.insert(call).values({
        ...input.call,
        messageId: row!.id,
        channelId: room.id,
        workspaceId: actor.workspaceId,
        startedBy: actor.userId,
      });
    if (root)
      await tx
        .update(message)
        .set({
          replyCount: sql`${message.replyCount} + 1`,
          lastReplySeq: row!.seq,
          lastReplyAt: row!.createdAt,
        })
        .where(eq(message.id, root.id));
    await tx
      .update(channel)
      .set({ lastMessageAt: row!.createdAt })
      .where(eq(channel.id, room.id));
    // Your own message is read.
    await tx
      .update(channelMember)
      .set({ lastReadSeq: row!.seq })
      .where(
        and(
          eq(channelMember.channelId, room.id),
          eq(channelMember.userId, actor.userId),
        ),
      );
    queued = await queueMessageEvent(tx, room, row!, people);
    bridged = await queueBridgeJobs(tx, row!);
    return row!;
  });
  if (queued) wakeDeliveries(db);
  if (bridged) wakeBridges(db);
  if (saved.notify.length) notifyPhones(db, saved.id);

  publish({
    workspaceId: actor.workspaceId,
    channelId: room.id,
    audience,
    kind: "message",
    messageId: saved.id,
    parentId: saved.parentId,
  });
  return (await viewsOf(db, actor, [saved]))[0]!;
}

export async function editMessage(
  db: Db,
  actor: Actor,
  input: { id: string; body: string },
) {
  const row = await findMessage(db, actor, input.id);
  if (row.authorId !== actor.userId || row.deletedAt)
    throw new TRPCError({
      code: "FORBIDDEN",
      message: "You can edit only your own messages.",
    });
  const [card] = await db
    .select({ messageId: call.messageId })
    .from(call)
    .where(eq(call.messageId, row.id));
  if (card)
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: "The card of a call cannot be edited.",
    });
  const text = input.body.trim();
  const { count } = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(attachment)
    .where(eq(attachment.messageId, row.id))
    .then((rows) => rows[0]!);
  if (!text && !count)
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: "Delete the message instead.",
    });
  if (text.length > MAX_BODY)
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: `A message can have up to ${MAX_BODY} characters.`,
    });
  const { channel: room } = await readableChannel(db, actor, row.channelId);
  await refuseBlocked(db, actor, room);
  const audience = await audienceOf(db, room);
  const people = await roomPeople(db, room, audience);
  const body = encodeMentions(text, people);
  if (body === row.body) return (await viewsOf(db, actor, [row]))[0]!;
  const mentions = mentionedIds(body).filter((id) =>
    people.some((person) => person.userId === id),
  );
  // A person mentioned in the edit gets a notice too. Nobody loses one.
  const notify = new Set([...row.notify, ...mentions]);
  notify.delete(actor.userId);
  if (room.kind === "group")
    for (const id of await blockersOf(db, actor.userId, [...notify]))
      notify.delete(id);
  const [updated] = await db
    .update(message)
    .set({ body, mentions, notify: [...notify], editedAt: new Date() })
    .where(eq(message.id, row.id))
    .returning();
  if (await queueBridgeJobs(db, row)) wakeBridges(db);
  publish({
    workspaceId: actor.workspaceId,
    channelId: row.channelId,
    audience,
    kind: "message",
    messageId: row.id,
    parentId: row.parentId,
  });
  return (await viewsOf(db, actor, [updated!]))[0]!;
}

/** Deletes a message and its files. Owners and admins may delete anyone's message. */
export async function deleteMessage(db: Db, actor: Actor, messageId: string) {
  const row = await findMessage(db, actor, messageId);
  if (row.deletedAt) return;
  if (row.authorId !== actor.userId && !actor.isAdmin)
    throw new TRPCError({
      code: "FORBIDDEN",
      message: "You can delete only your own messages.",
    });
  const { channel: room } = await readableChannel(db, actor, row.channelId);
  let bridged = 0;
  const files = await db.transaction(async (tx) => {
    await tx
      .update(message)
      .set({ deletedAt: new Date(), body: "", mentions: [], notify: [] })
      .where(eq(message.id, row.id));
    await tx.delete(call).where(eq(call.messageId, row.id));
    if (row.parentId)
      await tx
        .update(message)
        .set({ replyCount: sql`greatest(${message.replyCount} - 1, 0)` })
        .where(eq(message.id, row.parentId));
    bridged = await queueBridgeJobs(tx, row);
    return tx
      .delete(attachment)
      .where(eq(attachment.messageId, row.id))
      .returning({ id: attachment.id });
  });
  await removeFiles(files.map((file) => file.id));
  if (bridged) wakeBridges(db);
  publish({
    workspaceId: actor.workspaceId,
    channelId: row.channelId,
    audience: await audienceOf(db, room),
    kind: "message",
    messageId: row.id,
    parentId: row.parentId,
  });
}

/** Mentions of the person and replies in their threads and direct messages, newest first. */
export async function activity(
  db: DbOrTx,
  actor: Actor,
  input: { cursor?: number | null; limit?: number },
) {
  const limit = input.limit ?? PAGE_SIZE;
  const rows = await db
    .select({ message, channelName: channel.name, channelKind: channel.kind })
    .from(message)
    .innerJoin(channel, eq(channel.id, message.channelId))
    .leftJoin(
      channelMember,
      and(
        eq(channelMember.channelId, channel.id),
        eq(channelMember.userId, actor.userId),
      ),
    )
    .where(
      and(
        eq(message.workspaceId, actor.workspaceId),
        // A group the person left is closed to them, notices from before included.
        sql`(${channel.kind} = 'channel' or ${channelMember.userId} is not null)`,
        sql`${message.notify} @> array[${actor.userId}]::uuid[]`,
        isNull(message.deletedAt),
        input.cursor ? lt(message.seq, input.cursor) : undefined,
      ),
    )
    .orderBy(desc(message.seq))
    .limit(limit + 1);
  const page = rows.slice(0, limit);
  const views = await viewsOf(
    db,
    actor,
    page.map((row) => row.message),
  );
  return {
    items: views.map((item, index) => ({
      ...item,
      mentioned: page[index]!.message.mentions.includes(actor.userId),
      channelName: page[index]!.channelName,
      channelKind: page[index]!.channelKind,
    })),
    olderCursor:
      rows.length > limit ? (page[page.length - 1]?.message.seq ?? null) : null,
  };
}
