import type { ChannelRow } from "~/features/channels/server/schema";
import type {
  ConversationRow,
  MessageAttachment,
  MessageRow,
} from "~/features/conversations/server/schema";
import type { Db } from "~/platform/db";
import { and, desc, eq, gte, lt, sql } from "drizzle-orm";
import { ATTACHMENT_LABELS } from "~/features/channels/channel-kinds";
import { conversation, message } from "~/features/conversations/server/schema";
import {
  announceQuestion,
  MAX_BODY,
  notify,
  startConversation,
} from "~/features/conversations/server/service";
import { previewOf, subjectFrom } from "~/features/email/email-text";
import { findInbox } from "~/features/inbox/server/service";

export type IncomingMessage = {
  customerRef: string;
  externalId: string;
  at: Date;
  body: string;
  attachments: MessageAttachment[];
  customerName?: string | null;
  customerHandle?: string | null;
};

export type ReceivedMessage = {
  row: ConversationRow;
  saved: MessageRow;
  created: boolean;
};

const TAKEN_BACK = "Message taken back";

function shownText(body: string, attachments: MessageAttachment[]) {
  return (
    body || attachments.map((item) => ATTACHMENT_LABELS[item.type]).join(", ")
  );
}

/**
 * Files one message from a customer in their open conversation, or a new one. Returns null when
 * the message is there already: Meta repeats events.
 */
export async function receiveChannelMessage(
  db: Db,
  account: ChannelRow,
  incoming: IncomingMessage,
): Promise<ReceivedMessage | null> {
  const body = incoming.body.replace(/\r\n/g, "\n").trim().slice(0, MAX_BODY);
  const shown = shownText(body, incoming.attachments);
  if (!shown) return null;
  const result = await db.transaction(async (tx) => {
    // Two events of one customer at the same moment must not start two conversations.
    await tx.execute(
      sql`select pg_advisory_xact_lock(hashtextextended(${`${account.id}:${incoming.customerRef}`}, 10))`,
    );
    const [seen] = await tx
      .select({ id: message.id })
      .from(message)
      .where(
        and(
          eq(message.workspaceId, account.workspaceId),
          eq(message.externalId, incoming.externalId),
        ),
      );
    if (seen) return null;
    const ofCustomer = and(
      eq(conversation.channelId, account.id),
      eq(conversation.customerRef, incoming.customerRef),
    );
    const [latest] = await tx
      .select()
      .from(conversation)
      .where(ofCustomer)
      .orderBy(desc(conversation.number))
      .limit(1)
      .for("update");
    const now = new Date();
    let at = incoming.at > now ? now : incoming.at;
    const created = latest?.status !== "open";
    const current = created
      ? await startConversation(
          tx,
          { id: account.inboxId, workspaceId: account.workspaceId },
          {
            subject: subjectFrom(shown),
            channel: account.kind,
            channelId: account.id,
            customerRef: incoming.customerRef,
            customerName: incoming.customerName ?? latest?.customerName,
            customerHandle: incoming.customerHandle ?? latest?.customerHandle,
            customerAvatarUrl: latest?.customerAvatarUrl,
            lastMessageAt: at,
            createdAt: at,
          },
        )
      : latest!;
    // WhatsApp counts whole seconds. Messages of one second keep the order they came in.
    if (!created && at.getTime() % 1000 === 0) {
      const [last] = await tx
        .select({ createdAt: message.createdAt })
        .from(message)
        .where(
          and(
            eq(message.conversationId, current.id),
            gte(message.createdAt, at),
            lt(message.createdAt, new Date(at.getTime() + 1000)),
          ),
        )
        .orderBy(desc(message.createdAt))
        .limit(1);
      if (last) at = new Date(last.createdAt.getTime() + 1);
    }
    const [saved] = await tx
      .insert(message)
      .values({
        conversationId: current.id,
        workspaceId: account.workspaceId,
        author: "customer",
        source: account.kind,
        body,
        attachments: incoming.attachments,
        externalId: incoming.externalId,
        createdAt: at,
      })
      .returning();
    await tx
      .update(conversation)
      .set({
        lastCustomerMessageAt: sql`greatest(${conversation.lastCustomerMessageAt}, ${at.toISOString()}::timestamptz)`,
      })
      .where(ofCustomer);
    const newest = at >= current.lastMessageAt;
    const [row] = await tx
      .update(conversation)
      .set({
        waiting: true,
        preview: newest ? previewOf(shown) : undefined,
        lastMessageAt: newest ? at : undefined,
        customerName: incoming.customerName ?? undefined,
        customerHandle: incoming.customerHandle ?? undefined,
      })
      .where(eq(conversation.id, current.id))
      .returning();
    return { row: row!, saved: saved!, created };
  });
  if (result) notify(result.row, result.created ? "conversation" : "message");
  return result;
}

/** The customer took a message back, so its text and files go away here too. */
export async function unsendChannelMessage(
  db: Db,
  account: ChannelRow,
  externalId: string,
) {
  const row = await db.transaction(async (tx) => {
    const [gone] = await tx
      .select()
      .from(message)
      .where(
        and(
          eq(message.workspaceId, account.workspaceId),
          eq(message.externalId, externalId),
          eq(message.author, "customer"),
        ),
      )
      .for("update");
    if (!gone || gone.deletedAt) return null;
    await tx
      .update(message)
      .set({ body: "", attachments: [], deletedAt: new Date() })
      .where(eq(message.id, gone.id));
    const [last] = await tx
      .select({ id: message.id })
      .from(message)
      .where(eq(message.conversationId, gone.conversationId))
      .orderBy(desc(message.createdAt))
      .limit(1);
    const ownSubject = subjectFrom(shownText(gone.body, gone.attachments));
    const [row] = await tx
      .update(conversation)
      .set({
        preview:
          last?.id === gone.id ? TAKEN_BACK : sql`${conversation.preview}`,
        // The subject is the first message's text.
        subject: sql`case when ${conversation.subject} = ${ownSubject} then ${TAKEN_BACK} else ${conversation.subject} end`,
      })
      .where(eq(conversation.id, gone.conversationId))
      .returning();
    return row!;
  });
  if (row) notify(row, "message");
}

/** Marks an answer that WhatsApp took but did not deliver. The conversation waits for the team again. */
export async function markUndelivered(
  db: Db,
  account: ChannelRow,
  externalId: string,
  reason: string,
) {
  const row = await db.transaction(async (tx) => {
    const [failed] = await tx
      .update(message)
      .set({ sendError: reason })
      .where(
        and(
          eq(message.workspaceId, account.workspaceId),
          eq(message.externalId, externalId),
          eq(message.author, "team"),
        ),
      )
      .returning();
    if (!failed) return null;
    const [row] = await tx
      .update(conversation)
      .set({ waiting: true, status: "open", closedAt: null })
      .where(eq(conversation.id, failed.conversationId))
      .returning();
    return row!;
  });
  if (row) notify(row, "message");
  return Boolean(row);
}

/** WhatsApp gives a customer a new id when their phone number changes. */
export async function changeCustomerRef(
  db: Db,
  account: ChannelRow,
  from: string,
  to: string,
) {
  await db
    .update(conversation)
    .set({ customerRef: to })
    .where(
      and(
        eq(conversation.channelId, account.id),
        eq(conversation.customerRef, from),
      ),
    );
}

export async function announceChannelQuestion(
  db: Db,
  received: ReceivedMessage,
) {
  if (!received.created) return;
  const inbox = await findInbox(db, received.row.workspaceId);
  if (inbox) await announceQuestion(inbox, received.row, received.saved);
}
