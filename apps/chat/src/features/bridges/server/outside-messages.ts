import { randomUUID } from "node:crypto";
import type { BridgeRow } from "~/features/bridges/server/adapter";
import type { OutsideFile } from "~/features/bridges/server/schema";
import type { MentionPerson } from "~/features/messages/mentions";
import type { Actor } from "~/platform/actor";
import type { Db, DbOrTx } from "~/platform/db";
import { and, eq, isNull, sql } from "drizzle-orm";
import { SERVICE_NAMES } from "~/features/bridges/bridge-services";
import { queueBridgeJobs, wakeBridges } from "~/features/bridges/server/jobs";
import { bridgeBot, bridgeMessage } from "~/features/bridges/server/schema";
import { channel } from "~/features/channels/server/schema";
import { publish } from "~/features/live/server/live-bus";
import { workspaceMembers } from "~/features/members/server/members";
import { encodeMentions, mentionedIds } from "~/features/messages/mentions";
import { message } from "~/features/messages/server/schema";
import {
  deleteMessage,
  editMessage,
  MAX_BODY,
} from "~/features/messages/server/service";
import { notifyPhones } from "~/features/push/server/service";
import { env } from "~/platform/env";

// One outside message can notify this many people. With more names in it nobody gets a notice,
// so nobody outside can ping the whole workspace.
export const MAX_OUTSIDE_MENTIONS = 5;

// After an @ it stops the name from turning into a mention. It does not show.
const BREAK = "\u{200b}";

export type OutsideMessage = {
  externalId: string;
  // The outside thread it is in, and the message it answers. Either one puts it in a Chat thread.
  threadId?: string | null;
  replyTo?: string | null;
  // In Chat's own formatting.
  text: string;
  author: { name: string; iconUrl: string | null };
  files?: OutsideFile[];
};

function safeText(text: string, people: MentionPerson[]) {
  // Outside people write names, never Chat's own mention tokens.
  const typed = text.trim().replace(/<@(?=[0-9a-f-]{36}>)/g, `<@${BREAK}`);
  return mentionedIds(encodeMentions(typed, people)).length >
    MAX_OUTSIDE_MENTIONS
    ? typed.replaceAll("@", `@${BREAK}`)
    : typed;
}

function bodyOf(
  text: string,
  mappingId: string,
  files: OutsideFile[],
  people: MentionPerson[],
) {
  // A file name never mentions anyone, so names there cannot pass the limit of safeText.
  const links = files.map(
    (file, index) =>
      `[${
        file.name
          .replace(/[[\]\n]/g, " ")
          .replaceAll("@", `@${BREAK}`)
          .trim() || "File"
      }](${env.BASE_URL}/api/bridges/files/${mappingId}/${index})`,
  );
  const room = MAX_BODY - links.join("\n").length - 2;
  const safe = safeText(text, people);
  return [safe.length > room ? `${safe.slice(0, room)}…` : safe, ...links]
    .filter(Boolean)
    .join("\n");
}

async function mappingOf(db: DbOrTx, link: BridgeRow, externalId: string) {
  const [row] = await db
    .select()
    .from(bridgeMessage)
    .where(
      and(
        eq(bridgeMessage.bridgeId, link.id),
        eq(bridgeMessage.externalId, externalId),
      ),
    );
  return row ?? null;
}

async function threadRoot(db: DbOrTx, link: BridgeRow, externalId: string) {
  const mapping = await mappingOf(db, link, externalId);
  if (!mapping) return null;
  const find = (id: string) =>
    db
      .select()
      .from(message)
      .where(and(eq(message.id, id), isNull(message.deletedAt)))
      .then((rows) => rows[0] ?? null);
  const found = await find(mapping.messageId);
  return found?.parentId ? find(found.parentId) : found;
}

/** Posts an outside message to the channel. The same outside id again changes nothing. */
export async function postFromOutside(
  db: Db,
  link: BridgeRow,
  input: OutsideMessage,
) {
  const files = input.files ?? [];
  const mappingId = randomUUID();
  const messageId = randomUUID();
  const people = await workspaceMembers(db, link.workspaceId);
  const body = encodeMentions(
    bodyOf(input.text, mappingId, files, people),
    people,
  );
  if (!body) return null;
  const mentions = mentionedIds(body);
  const [room] = await db
    .select({ archivedAt: channel.archivedAt, service: bridgeBot.service })
    .from(channel)
    .innerJoin(bridgeBot, eq(bridgeBot.id, link.botId))
    .where(eq(channel.id, link.channelId));
  if (!room || room.archivedAt) return null;
  const root =
    (input.threadId && (await threadRoot(db, link, input.threadId))) ||
    (input.replyTo && (await threadRoot(db, link, input.replyTo))) ||
    null;
  const talkers = root
    ? await db
        .selectDistinct({ authorId: message.authorId })
        .from(message)
        .where(and(eq(message.parentId, root.id), isNull(message.deletedAt)))
    : [];
  const notify = new Set([
    ...mentions,
    ...(root ? [root.authorId] : []),
    ...talkers.map((row) => row.authorId),
  ]);

  const saved = await db.transaction(async (tx) => {
    // First, so a second copy of the event waits here and then stops.
    const [mapping] = await tx
      .insert(bridgeMessage)
      .values({
        id: mappingId,
        bridgeId: link.id,
        messageId,
        origin: "outside",
        externalId: input.externalId,
        threadId: input.threadId ?? null,
        files,
      })
      .onConflictDoNothing()
      .returning({ id: bridgeMessage.id });
    if (!mapping) return null;
    const [row] = await tx
      .insert(message)
      .values({
        id: messageId,
        workspaceId: link.workspaceId,
        channelId: link.channelId,
        parentId: root?.id ?? null,
        // Like a webhook post, with the service in `via`.
        authorId: link.id,
        botName: input.author.name.trim().slice(0, 80) || "Someone",
        botIconUrl: input.author.iconUrl,
        via: SERVICE_NAMES[room.service],
        body,
        mentions,
        notify: [...notify].filter((id) =>
          people.some((person) => person.userId === id),
        ),
      })
      .returning();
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
      .where(eq(channel.id, link.channelId));
    return { queued: await queueBridgeJobs(tx, row!) };
  });
  if (!saved) return null;
  if (saved.queued) wakeBridges(db);
  publish({
    workspaceId: link.workspaceId,
    channelId: link.channelId,
    audience: null,
    kind: "message",
    messageId,
    parentId: root?.id ?? null,
  });
  if (mentions.length) notifyPhones(db, messageId);
  return messageId;
}

// The link is the author of its messages, so it may edit and delete them, and only them.
const actorOf = (link: BridgeRow): Actor => ({
  userId: link.id,
  workspaceId: link.workspaceId,
  isAdmin: false,
});

/** Takes over an outside edit. Edits of messages from Chat or from before the link change nothing. */
export async function editFromOutside(
  db: Db,
  link: BridgeRow,
  input: { externalId: string; text: string; editedAt: Date },
) {
  const mapping = await mappingOf(db, link, input.externalId);
  if (mapping?.origin !== "outside") return;
  if (mapping.editedAt && mapping.editedAt >= input.editedAt) return;
  const people = await workspaceMembers(db, link.workspaceId);
  const body = bodyOf(input.text, mapping.id, mapping.files, people);
  const [row] = await db
    .select({ deletedAt: message.deletedAt })
    .from(message)
    .where(eq(message.id, mapping.messageId));
  if (!body || !row || row.deletedAt) return;
  await editMessage(db, actorOf(link), { id: mapping.messageId, body });
  await db
    .update(bridgeMessage)
    .set({ editedAt: input.editedAt })
    .where(eq(bridgeMessage.id, mapping.id));
}

export async function deleteFromOutside(
  db: Db,
  link: BridgeRow,
  externalId: string,
) {
  const mapping = await mappingOf(db, link, externalId);
  if (mapping?.origin !== "outside") return;
  await deleteMessage(db, actorOf(link), mapping.messageId);
}
