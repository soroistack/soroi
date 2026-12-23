import { randomBytes } from "node:crypto";
import type {
  ConversationRow,
  ConversationStatus,
  MessageRow,
} from "~/features/conversations/server/schema";
import type { InboxRow } from "~/features/inbox/server/schema";
import type { Actor } from "~/platform/actor";
import type { Db, DbOrTx } from "~/platform/db";
import { TRPCError } from "@trpc/server";
import { and, asc, desc, eq, ilike, isNull, or, sql } from "drizzle-orm";
import { isChannelKind, replyWindow } from "~/features/channels/channel-kinds";
import { channel } from "~/features/channels/server/schema";
import { sendToChannel } from "~/features/channels/server/send";
import { conversation, message } from "~/features/conversations/server/schema";
import { previewOf, subjectFrom } from "~/features/email/email-text";
import {
  emailReplyToCustomer,
  emailNewQuestion,
} from "~/features/email/server/outgoing";
import { findInbox } from "~/features/inbox/server/service";
import { isVisitorOnline, publish } from "~/features/live/server/live-bus";
import { memberRole } from "~/features/members/server/members";
import { env } from "~/platform/env";

export const MAX_BODY = 20_000;

export function conversationView(row: ConversationRow) {
  return {
    id: row.id,
    number: row.number,
    subject: row.subject,
    status: row.status,
    assigneeId: row.assigneeId,
    customerName: row.customerName,
    customerEmail: row.customerEmail,
    customerHandle: row.customerHandle,
    customerAvatarUrl: row.customerAvatarUrl,
    channel: row.channel,
    // Null for the chat widget and e-mail: they take an answer at any time.
    replyWindow:
      isChannelKind(row.channel) && row.lastCustomerMessageAt
        ? replyWindow(
            row.channel,
            row.lastCustomerMessageAt,
            env.META_HUMAN_AGENT,
          )
        : null,
    pageUrl: row.pageUrl,
    waiting: row.waiting,
    preview: row.preview,
    lastMessageAt: row.lastMessageAt,
    createdAt: row.createdAt,
    closedAt: row.closedAt,
  };
}

export function messageView(row: MessageRow) {
  return {
    id: row.id,
    author: row.author,
    authorId: row.authorId,
    via: row.via,
    source: row.source,
    body: row.body,
    attachments: row.attachments.map((item, index) => ({
      type: item.type,
      name: item.name ?? null,
      // Files load through Support, so only the workspace's members open them.
      url:
        item.type === "link"
          ? (item.url ?? null)
          : item.url || item.mediaId
            ? `/api/channels/media/${row.id}/${index}`
            : null,
    })),
    deletedAt: row.deletedAt,
    sendError: row.sendError,
    emailedAt: row.emailedAt,
    createdAt: row.createdAt,
  };
}

export type ConversationView = ReturnType<typeof conversationView>;
export type MessageView = ReturnType<typeof messageView>;

function cleanBody(body: string) {
  const text = body.replace(/\r\n/g, "\n").trim();
  if (!text) {
    throw new TRPCError({ code: "BAD_REQUEST", message: "Write a message." });
  }
  if (text.length > MAX_BODY) {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: `A message can be ${MAX_BODY} characters at most.`,
    });
  }
  return text;
}

export function notify(row: ConversationRow, kind: "message" | "conversation") {
  publish({
    workspaceId: row.workspaceId,
    conversationId: row.id,
    number: row.number,
    visitorHash: row.visitorHash,
    kind,
  });
}

// ---------------------------------------------------------------- team side

export type ListFilter = {
  status?: ConversationStatus | "all";
  assignee?: "all" | "me" | "none";
  waitingOnly?: boolean;
  query?: string;
  limit?: number;
};

export async function listConversations(
  db: DbOrTx,
  actor: Actor,
  filter: ListFilter = {},
) {
  const status = filter.status ?? "open";
  const query = filter.query?.trim();
  const like = query ? `%${query.replace(/[%_\\]/g, "\\$&")}%` : null;
  const rows = await db
    .select()
    .from(conversation)
    .where(
      and(
        eq(conversation.workspaceId, actor.workspaceId),
        status === "all" ? undefined : eq(conversation.status, status),
        filter.assignee === "me"
          ? eq(conversation.assigneeId, actor.userId)
          : filter.assignee === "none"
            ? isNull(conversation.assigneeId)
            : undefined,
        filter.waitingOnly ? eq(conversation.waiting, true) : undefined,
        like
          ? or(
              ilike(conversation.subject, like),
              ilike(conversation.customerEmail, like),
              ilike(conversation.customerName, like),
              ilike(conversation.customerHandle, like),
              ilike(conversation.preview, like),
              /^\d+$/.test(query!)
                ? eq(conversation.number, Number(query))
                : undefined,
            )
          : undefined,
      ),
    )
    .orderBy(desc(conversation.lastMessageAt))
    .limit(Math.min(filter.limit ?? 100, 200));
  return rows.map(conversationView);
}

export async function conversationCounts(db: DbOrTx, actor: Actor) {
  const [row] = await db
    .select({
      open: sql<number>`count(*) filter (where ${conversation.status} = 'open')::int`,
      waiting: sql<number>`count(*) filter (where ${conversation.status} = 'open' and ${conversation.waiting})::int`,
      mine: sql<number>`count(*) filter (where ${conversation.status} = 'open' and ${conversation.assigneeId} = ${actor.userId})::int`,
      unassigned: sql<number>`count(*) filter (where ${conversation.status} = 'open' and ${conversation.assigneeId} is null)::int`,
    })
    .from(conversation)
    .where(eq(conversation.workspaceId, actor.workspaceId));
  return row ?? { open: 0, waiting: 0, mine: 0, unassigned: 0 };
}

async function conversationByNumber(
  db: DbOrTx,
  actor: Actor,
  number: number,
  lock = false,
) {
  const query = db
    .select()
    .from(conversation)
    .where(
      and(
        eq(conversation.workspaceId, actor.workspaceId),
        eq(conversation.number, number),
      ),
    );
  const [row] = lock ? await query.for("update") : await query;
  if (!row) {
    throw new TRPCError({
      code: "NOT_FOUND",
      message: `There is no conversation #${number}.`,
    });
  }
  return row;
}

export async function getConversation(
  db: DbOrTx,
  actor: Actor,
  number: number,
) {
  const row = await conversationByNumber(db, actor, number);
  const messages = await db
    .select()
    .from(message)
    .where(eq(message.conversationId, row.id))
    .orderBy(asc(message.createdAt));
  const [account] = row.channelId
    ? await db
        .select({
          name: channel.name,
          connected: sql<boolean>`${channel.tokenEncrypted} is not null`,
        })
        .from(channel)
        .where(eq(channel.id, row.channelId))
    : [];
  return {
    conversation: conversationView(row),
    account: account ?? null,
    messages: messages.map(messageView),
  };
}

export type TeamReply = {
  number: number;
  body: string;
  close?: boolean;
  // The agent's client name for a reply over MCP.
  via?: string | null;
};

// A team reply shows live in the customer's widget. It also goes out by e-mail when the
// customer left an address and has no widget open, or wrote by e-mail. On a connected channel it
// goes to Meta first: a refused answer is not saved, so the person can change it and try again.
export async function replyToConversation(
  db: Db,
  actor: Actor,
  input: TeamReply,
) {
  const body = cleanBody(input.body);
  const target = await conversationByNumber(db, actor, input.number);
  const externalId = isChannelKind(target.channel)
    ? await sendToChannel(db, target, body, Boolean(input.via))
    : null;
  const { row, saved } = await db.transaction(async (tx) => {
    const current = await conversationByNumber(tx, actor, input.number, true);
    const now = new Date();
    const [saved] = await tx
      .insert(message)
      .values({
        conversationId: current.id,
        workspaceId: actor.workspaceId,
        author: "team",
        authorId: actor.userId,
        via: input.via ?? null,
        source: "app",
        body,
        externalId,
        createdAt: now,
      })
      .returning();
    const [row] = await tx
      .update(conversation)
      .set({
        waiting: false,
        preview: previewOf(body),
        lastMessageAt: now,
        // Answering a closed conversation opens it again, unless the reply closes it.
        status: input.close ? "closed" : "open",
        closedAt: input.close ? now : null,
        // The first person to answer takes an unassigned conversation.
        assigneeId: current.assigneeId ?? actor.userId,
      })
      .where(eq(conversation.id, current.id))
      .returning();
    return { row: row!, saved: saved! };
  });
  notify(row, "message");

  let emailed = false;
  const wantsEmail =
    row.customerEmail &&
    (row.channel === "email" || !isVisitorOnline(row.visitorHash));
  if (wantsEmail) {
    const inbox = await findInbox(db, actor.workspaceId);
    if (inbox) {
      try {
        emailed = await emailReplyToCustomer(db, inbox, row, saved);
      } catch (error) {
        console.error(`Reply e-mail for #${row.number} failed`, error);
      }
    }
    if (emailed) {
      await db
        .update(message)
        .set({ emailedAt: new Date() })
        .where(eq(message.id, saved.id));
    }
  }
  return {
    conversation: conversationView(row),
    message: { ...messageView(saved), emailedAt: emailed ? new Date() : null },
    emailed,
  };
}

export type ConversationChanges = {
  number: number;
  status?: ConversationStatus;
  // A user id, or null for nobody.
  assigneeId?: string | null;
};

export async function updateConversation(
  db: DbOrTx,
  actor: Actor,
  changes: ConversationChanges,
) {
  const current = await conversationByNumber(db, actor, changes.number);
  if (changes.assigneeId) {
    const role = await memberRole(db, actor.workspaceId, changes.assigneeId);
    if (!role) {
      throw new TRPCError({
        code: "BAD_REQUEST",
        message: "Only people in the workspace can take a conversation.",
      });
    }
  }
  const [row] = await db
    .update(conversation)
    .set({
      status: changes.status,
      closedAt:
        changes.status === undefined
          ? undefined
          : changes.status === "closed"
            ? (current.closedAt ?? new Date())
            : null,
      assigneeId: changes.assigneeId,
    })
    .where(eq(conversation.id, current.id))
    .returning();
  notify(row!, "conversation");
  return conversationView(row!);
}

// ------------------------------------------------------------ customer side

export type CustomerMessage = {
  body: string;
  source: "chat" | "email";
  // Null starts a new conversation.
  conversationId: string | null;
  subject?: string | null;
  customerName?: string | null;
  customerEmail?: string | null;
  visitorHash?: string | null;
  pageUrl?: string | null;
  emailMessageId?: string | null;
};

function replyKey() {
  return randomBytes(12).toString("hex");
}

type NewConversation = Omit<
  typeof conversation.$inferInsert,
  "workspaceId" | "inboxId" | "number" | "replyKey"
>;

export async function startConversation(
  tx: DbOrTx,
  inbox: Pick<InboxRow, "id" | "workspaceId">,
  values: NewConversation,
) {
  // Numbers count up per workspace. The lock keeps two new questions from taking one number.
  await tx.execute(
    sql`select pg_advisory_xact_lock(hashtextextended(${inbox.workspaceId}::text, 91))`,
  );
  const [last] = await tx
    .select({
      number: sql<number>`coalesce(max(${conversation.number}), 0)::int`,
    })
    .from(conversation)
    .where(eq(conversation.workspaceId, inbox.workspaceId));
  const [made] = await tx
    .insert(conversation)
    .values({
      ...values,
      workspaceId: inbox.workspaceId,
      inboxId: inbox.id,
      number: (last?.number ?? 0) + 1,
      replyKey: replyKey(),
    })
    .returning();
  return made!;
}

export async function announceQuestion(
  inbox: InboxRow,
  row: ConversationRow,
  first: MessageRow,
) {
  if (!inbox.notifyEmail) return;
  try {
    await emailNewQuestion(inbox, row, first);
  } catch (error) {
    console.error(`New question notice for #${row.number} failed`, error);
  }
}

/** Stores a message from a customer, in a new or an open conversation. */
export async function addCustomerMessage(
  db: Db,
  inbox: InboxRow,
  input: CustomerMessage,
) {
  const body = cleanBody(input.body);
  const { row, saved, created } = await db.transaction(async (tx) => {
    const now = new Date();
    let current: ConversationRow;
    let created = false;
    if (input.conversationId) {
      const [found] = await tx
        .select()
        .from(conversation)
        .where(
          and(
            eq(conversation.id, input.conversationId),
            eq(conversation.inboxId, inbox.id),
          ),
        )
        .for("update");
      if (!found) throw new Error("The conversation is gone.");
      current = found;
    } else {
      current = await startConversation(tx, inbox, {
        subject: input.subject?.trim() || subjectFrom(body),
        channel: input.source,
        customerName: input.customerName?.trim() || null,
        customerEmail: input.customerEmail?.trim().toLowerCase() || null,
        visitorHash: input.visitorHash ?? null,
        pageUrl: input.pageUrl ?? null,
        createdAt: now,
      });
      created = true;
    }
    const [saved] = await tx
      .insert(message)
      .values({
        conversationId: current.id,
        workspaceId: inbox.workspaceId,
        author: "customer",
        source: input.source,
        body,
        emailMessageId: input.emailMessageId ?? null,
        createdAt: now,
      })
      .returning();
    const [row] = await tx
      .update(conversation)
      .set({
        waiting: true,
        status: "open",
        closedAt: null,
        preview: previewOf(body),
        lastMessageAt: now,
        customerName:
          current.customerName ?? (input.customerName?.trim() || null),
        customerEmail:
          current.customerEmail ??
          (input.customerEmail?.trim().toLowerCase() || null),
        lastEmailMessageId: input.emailMessageId ?? current.lastEmailMessageId,
      })
      .where(eq(conversation.id, current.id))
      .returning();
    return { row: row!, saved: saved!, created };
  });
  notify(row, created ? "conversation" : "message");
  if (created) await announceQuestion(inbox, row, saved);
  return { conversation: row, message: saved, created };
}

/** The visitor's latest conversation in this inbox, with its messages. */
export async function visitorConversation(
  db: DbOrTx,
  inboxId: string,
  visitorHash: string,
) {
  const [row] = await db
    .select()
    .from(conversation)
    .where(
      and(
        eq(conversation.inboxId, inboxId),
        eq(conversation.visitorHash, visitorHash),
      ),
    )
    .orderBy(desc(conversation.createdAt))
    .limit(1);
  if (!row) return null;
  const messages = await db
    .select()
    .from(message)
    .where(eq(message.conversationId, row.id))
    .orderBy(asc(message.createdAt));
  return { row, messages };
}

export async function setVisitorContact(
  db: DbOrTx,
  conversationId: string,
  contact: { name?: string | null; email?: string | null },
) {
  const [row] = await db
    .update(conversation)
    .set({
      customerName: contact.name?.trim() || undefined,
      customerEmail: contact.email?.trim().toLowerCase() || undefined,
    })
    .where(eq(conversation.id, conversationId))
    .returning();
  if (row) notify(row, "conversation");
  return row ?? null;
}
