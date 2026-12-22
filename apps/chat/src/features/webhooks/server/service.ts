import { randomBytes, randomUUID } from "node:crypto";
import type { ChannelRow } from "~/features/channels/server/service";
import type { MentionPerson } from "~/features/messages/mentions";
import type { WebhookKind } from "~/features/webhooks/server/schema";
import type { IncomingPost } from "~/features/webhooks/slack-payload";
import type { Actor } from "~/platform/actor";
import type { Db, DbOrTx } from "~/platform/db";
import { TRPCError } from "@trpc/server";
import { and, asc, eq, sql } from "drizzle-orm";
import { channel } from "~/features/channels/server/schema";
import { canManage, readableChannel } from "~/features/channels/server/service";
import { attachment } from "~/features/files/server/schema";
import { publish } from "~/features/live/server/live-bus";
import { workspaceMembers } from "~/features/members/server/members";
import {
  decodeMentions,
  encodeMentions,
  mentionedIds,
  mentionLabel,
} from "~/features/messages/mentions";
import { message } from "~/features/messages/server/schema";
import { notifyPhones } from "~/features/push/server/service";
import {
  newSigningSecret,
  receiverUrlProblem,
} from "~/features/webhooks/server/deliver";
import { webhook, webhookDelivery } from "~/features/webhooks/server/schema";
import { sendNow } from "~/features/webhooks/server/worker";
import { env } from "~/platform/env";

export const MAX_HOOKS_PER_CHANNEL = 10;
const MAX_BOT_BODY = 8000;

type WebhookRow = typeof webhook.$inferSelect;

export function incomingUrl(secret: string) {
  return `${env.BASE_URL}/api/hooks/${secret}`;
}

function view(row: WebhookRow) {
  return {
    id: row.id,
    kind: row.kind,
    name: row.name,
    // Incoming: the URL to post to. Outgoing: the receiver.
    url: row.kind === "incoming" ? incomingUrl(row.secret) : row.url!,
    signingSecret: row.kind === "outgoing" ? row.secret : null,
    createdBy: row.createdBy,
    createdAt: row.createdAt,
    lastUsedAt: row.lastUsedAt,
    lastStatus: row.lastStatus,
  };
}

export type WebhookView = ReturnType<typeof view>;

/** The channel if the person may set up its webhooks: its maker, owners and admins. */
async function managedChannel(db: DbOrTx, actor: Actor, channelId: string) {
  const { channel: room } = await readableChannel(db, actor, channelId);
  if (!canManage(actor, room))
    throw new TRPCError({
      code: "FORBIDDEN",
      message:
        "Only the channel's maker, owners and admins can set up webhooks.",
    });
  return room;
}

async function managedHook(db: DbOrTx, actor: Actor, id: string) {
  const [row] = await db
    .select()
    .from(webhook)
    .where(and(eq(webhook.id, id), eq(webhook.workspaceId, actor.workspaceId)));
  if (!row)
    throw new TRPCError({ code: "NOT_FOUND", message: "No such webhook." });
  await managedChannel(db, actor, row.channelId);
  return row;
}

export async function listWebhooks(
  db: DbOrTx,
  actor: Actor,
  channelId: string,
) {
  await managedChannel(db, actor, channelId);
  const rows = await db
    .select()
    .from(webhook)
    .where(eq(webhook.channelId, channelId))
    .orderBy(asc(webhook.createdAt));
  return rows.map(view);
}

export async function createWebhook(
  db: DbOrTx,
  actor: Actor,
  input: {
    channelId: string;
    kind: WebhookKind;
    name: string;
    url?: string | null;
  },
) {
  const room = await managedChannel(db, actor, input.channelId);
  if (room.archivedAt)
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: "The channel is archived.",
    });
  const name = input.name.trim();
  if (!name)
    throw new TRPCError({ code: "BAD_REQUEST", message: "Give it a name." });
  const url = input.url?.trim() ?? "";
  if (input.kind === "outgoing") {
    const problem = receiverUrlProblem(url);
    if (problem) throw new TRPCError({ code: "BAD_REQUEST", message: problem });
  }
  const [{ count }] = (await db
    .select({ count: sql<number>`count(*)::int` })
    .from(webhook)
    .where(eq(webhook.channelId, room.id))) as [{ count: number }];
  if (count >= MAX_HOOKS_PER_CHANNEL)
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: `A channel can have up to ${MAX_HOOKS_PER_CHANNEL} webhooks.`,
    });
  const [row] = await db
    .insert(webhook)
    .values({
      workspaceId: actor.workspaceId,
      channelId: room.id,
      kind: input.kind,
      name,
      secret:
        input.kind === "incoming"
          ? randomBytes(24).toString("base64url")
          : newSigningSecret(),
      url: input.kind === "outgoing" ? url : null,
      createdBy: actor.userId,
    })
    .returning();
  return view(row!);
}

export async function deleteWebhook(db: DbOrTx, actor: Actor, id: string) {
  const row = await managedHook(db, actor, id);
  await db.delete(webhook).where(eq(webhook.id, row.id));
}

// Slack's error codes, so Slack clients log something they know.
export type PostOutcome =
  | { ok: true; messageId: string }
  | { ok: false; status: number; code: string };

/** Posts a message from an incoming webhook, by its secret. */
export async function postFromHook(
  db: Db,
  secret: string,
  post: IncomingPost,
): Promise<PostOutcome> {
  const [found] = await db
    .select({ hook: webhook, room: channel })
    .from(webhook)
    .innerJoin(channel, eq(channel.id, webhook.channelId))
    .where(and(eq(webhook.secret, secret), eq(webhook.kind, "incoming")));
  if (!found) return { ok: false, status: 404, code: "no_service" };
  return postAsBot(db, found.hook, found.room, post);
}

async function postAsBot(
  db: Db,
  hook: WebhookRow,
  room: ChannelRow,
  post: IncomingPost,
): Promise<PostOutcome> {
  if (room.archivedAt)
    return { ok: false, status: 410, code: "channel_is_archived" };
  if (post.text.length > MAX_BOT_BODY)
    return { ok: false, status: 400, code: "msg_too_long" };
  // @Name of a member becomes a mention, like in a message a person writes.
  const people = await workspaceMembers(db, hook.workspaceId);
  const body = encodeMentions(post.text, people);
  const mentions = mentionedIds(body).filter((id) =>
    people.some((person) => person.userId === id),
  );
  const saved = await db.transaction(async (tx) => {
    const [row] = await tx
      .insert(message)
      .values({
        workspaceId: hook.workspaceId,
        channelId: room.id,
        authorId: hook.id,
        body,
        mentions,
        notify: mentions,
        botName: post.username ?? hook.name,
        botIconUrl: post.iconUrl,
      })
      .returning();
    await tx
      .update(channel)
      .set({ lastMessageAt: row!.createdAt })
      .where(eq(channel.id, room.id));
    await tx
      .update(webhook)
      .set({ lastUsedAt: row!.createdAt })
      .where(eq(webhook.id, hook.id));
    return row!;
  });
  publish({
    workspaceId: hook.workspaceId,
    channelId: room.id,
    audience: null,
    kind: "message",
    messageId: saved.id,
    parentId: null,
  });
  if (mentions.length) notifyPhones(db, saved.id);
  return { ok: true, messageId: saved.id };
}

type MessageRow = typeof message.$inferSelect;

export function messageUrl(row: Pick<MessageRow, "channelId" | "parentId">) {
  const base = `${env.BASE_URL}/c/${row.channelId}`;
  return row.parentId ? `${base}?thread=${row.parentId}` : base;
}

/**
 * Queues a message.created event for each outgoing webhook of the channel, in the send's transaction.
 * Posts from incoming webhooks send no event: a receiver that posts back would loop.
 */
export async function queueMessageEvent(
  tx: DbOrTx,
  room: ChannelRow,
  row: MessageRow,
  people: MentionPerson[],
) {
  if (room.kind !== "channel" || row.botName) return 0;
  const hooks = await tx
    .select({ id: webhook.id })
    .from(webhook)
    .where(and(eq(webhook.channelId, room.id), eq(webhook.kind, "outgoing")));
  if (!hooks.length) return 0;
  const files = await tx
    .select({
      name: attachment.name,
      type: attachment.type,
      size: attachment.size,
    })
    .from(attachment)
    .where(eq(attachment.messageId, row.id));
  const names = new Map(
    people.map((person) => [person.userId, mentionLabel(person)]),
  );
  const nameOf = (userId: string) => names.get(userId) ?? "Former member";
  const payload = {
    type: "message.created",
    timestamp: row.createdAt.toISOString(),
    data: {
      workspaceId: row.workspaceId,
      channel: { id: room.id, name: room.name },
      message: {
        id: row.id,
        seq: row.seq,
        parentId: row.parentId,
        text: decodeMentions(row.body, nameOf),
        createdAt: row.createdAt.toISOString(),
        url: messageUrl(row),
        author: { id: row.authorId, name: nameOf(row.authorId) },
        via: row.via,
        mentions: row.mentions.map((id) => ({ id, name: nameOf(id) })),
        files,
      },
    },
  };
  await tx
    .insert(webhookDelivery)
    .values(hooks.map((hook) => ({ webhookId: hook.id, payload })));
  return hooks.length;
}

/**
 * Incoming: posts a test message to the channel. Outgoing: sends a ping event now and
 * returns the receiver's answer. A failed ping is not retried.
 */
export async function testWebhook(db: Db, actor: Actor, id: string) {
  const hook = await managedHook(db, actor, id);
  const [room] = await db
    .select()
    .from(channel)
    .where(eq(channel.id, hook.channelId));
  if (hook.kind === "incoming") {
    const posted = await postAsBot(db, hook, room!, {
      text: `Test message from the webhook "${hook.name}". It works.`,
      username: null,
      iconUrl: null,
    });
    return posted.ok
      ? { ok: true, message: "Posted a test message to the channel." }
      : { ok: false, message: "The channel is archived." };
  }
  const result = await sendNow(
    db,
    hook,
    {
      type: "ping",
      timestamp: new Date().toISOString(),
      data: {
        workspaceId: hook.workspaceId,
        webhookId: hook.id,
        channel: { id: room!.id, name: room!.name },
      },
    },
    randomUUID(),
  );
  return result.ok
    ? { ok: true, message: `The receiver answered ${result.status}.` }
    : { ok: false, message: `The receiver failed: ${result.error}` };
}
