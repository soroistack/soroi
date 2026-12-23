import type {
  ConversationView,
  MessageView,
} from "~/features/conversations/server/service";
import type { Actor } from "~/platform/actor";
import type { Db } from "~/platform/db";
import { TRPCError } from "@trpc/server";
import { z } from "zod/v4";
import {
  CHANNEL_NAMES,
  isChannelKind,
} from "~/features/channels/channel-kinds";
import {
  conversationCounts,
  getConversation,
  listConversations,
  MAX_BODY,
  replyToConversation,
  updateConversation,
} from "~/features/conversations/server/service";
import { emailReady } from "~/features/email/server/mailer";
import { findInbox, inboxView } from "~/features/inbox/server/service";
import {
  displayName,
  workspaceMembers,
} from "~/features/members/server/members";

// The person and agent behind one MCP call, from Account's relay token.
export interface McpActor extends Actor {
  canWrite: boolean;
  clientName: string;
}

export interface ToolContext {
  db: Db;
  actor: McpActor;
  baseUrl: string;
}

export interface ToolOutput {
  text: string;
  data?: unknown;
  isError?: boolean;
}

// Method syntax keeps the input parameter bivariant, so typed tools fit in one list.
export interface McpTool<TInput = unknown> {
  name: string;
  title: string;
  description: string;
  write: boolean;
  input: z.ZodType<TInput>;
  run(ctx: ToolContext, input: TInput): Promise<ToolOutput>;
}

function defineTool<TInput>(tool: McpTool<TInput>): McpTool<TInput> {
  return tool;
}

const link = (ctx: ToolContext, number: number) =>
  `${ctx.baseUrl}/inbox/${number}`;

const number = z
  .number()
  .int()
  .positive()
  .describe("The conversation number, like 12 for #12");

async function namer(ctx: ToolContext) {
  const members = await workspaceMembers(ctx.db, ctx.actor.workspaceId);
  const names = new Map(members.map((m) => [m.userId, displayName(m)]));
  return (userId: string | null) =>
    userId ? (names.get(userId) ?? "Former member") : null;
}

async function resolvePerson(ctx: ToolContext, text: string) {
  const wanted = text.trim().toLowerCase();
  if (wanted === "me") return ctx.actor.userId;
  if (wanted === "none" || wanted === "nobody") return null;
  const members = await workspaceMembers(ctx.db, ctx.actor.workspaceId);
  const found =
    members.find((m) => m.userId === wanted) ??
    members.find((m) => m.email.toLowerCase() === wanted) ??
    members.find((m) => m.name.trim().toLowerCase() === wanted) ??
    members.find((m) => m.email.split("@")[0]!.toLowerCase() === wanted);
  if (!found) {
    throw new TRPCError({
      code: "NOT_FOUND",
      message: `Nobody in the workspace is called "${text}". Use "me", "none", a name or an e-mail.`,
    });
  }
  return found.userId;
}

function conversationOut(
  ctx: ToolContext,
  nameOf: (userId: string | null) => string | null,
  item: ConversationView,
) {
  return {
    number: item.number,
    subject: item.subject,
    status: item.status,
    waitingForTeam: item.waiting && item.status === "open",
    assignee: nameOf(item.assigneeId),
    customer: {
      name: item.customerName,
      email: item.customerEmail,
      ...(item.customerHandle ? { handle: item.customerHandle } : {}),
    },
    channel: item.channel,
    ...(item.replyWindow
      ? { agentsCanReplyUntil: item.replyWindow.agentsUntil.toISOString() }
      : {}),
    pageUrl: item.pageUrl,
    lastMessage: item.preview,
    lastMessageAt: item.lastMessageAt.toISOString(),
    url: link(ctx, item.number),
  };
}

function messageOut(
  ctx: ToolContext,
  nameOf: (userId: string | null) => string | null,
  item: MessageView,
) {
  return {
    from: item.author === "customer" ? "customer" : nameOf(item.authorId),
    at: item.createdAt.toISOString(),
    text: item.deletedAt ? "(the customer took this message back)" : item.body,
    ...(item.attachments.length > 0
      ? {
          attachments: item.attachments.map(({ type, name, url }) => ({
            type,
            name,
            url: url?.startsWith("/") ? `${ctx.baseUrl}${url}` : url,
          })),
        }
      : {}),
    ...(item.via ? { via: item.via } : {}),
    ...(item.author === "team" && item.emailedAt ? { emailed: true } : {}),
    ...(item.sendError ? { notDelivered: item.sendError } : {}),
  };
}

export const tools: McpTool[] = [
  defineTool({
    name: "get_inbox",
    title: "Get the inbox",
    description:
      "Shows the workspace's support inbox: its name, its e-mail address, the script tag for the chat widget and how many conversations are open and waiting for an answer.",
    write: false,
    input: z.object({}),
    async run(ctx) {
      const row = await findInbox(ctx.db, ctx.actor.workspaceId);
      if (!row) {
        return {
          text: `The workspace has no inbox yet. It is made when someone opens ${ctx.baseUrl}.`,
        };
      }
      const counts = await conversationCounts(ctx.db, ctx.actor);
      const view = inboxView(row);
      return {
        text: `${counts.waiting} conversations wait for an answer, ${counts.open} are open. ${ctx.baseUrl}`,
        data: {
          name: view.name,
          address: view.address,
          widgetScript: view.snippet,
          chatPage: view.chatPageUrl,
          emailOut: emailReady,
          counts,
        },
      };
    },
  }),
  defineTool({
    name: "list_conversations",
    title: "List conversations",
    description:
      "Lists customer conversations, newest activity first. `waitingForTeam` is true when the customer wrote last. Defaults to open conversations. `channel` is chat (the widget), email, messenger, instagram or whatsapp. On the last three an agent can answer only until `agentsCanReplyUntil`.",
    write: false,
    input: z.object({
      status: z.enum(["open", "closed", "all"]).optional(),
      assignee: z
        .enum(["all", "me", "none"])
        .optional()
        .describe("Only mine, only unassigned, or all"),
      waitingOnly: z
        .boolean()
        .optional()
        .describe("Only conversations where the customer wrote last"),
      query: z
        .string()
        .max(200)
        .optional()
        .describe(
          "Words in the subject, last message, customer name or e-mail",
        ),
      limit: z.number().int().min(1).max(200).optional(),
    }),
    async run(ctx, input) {
      const [rows, nameOf] = await Promise.all([
        listConversations(ctx.db, ctx.actor, input),
        namer(ctx),
      ]);
      return {
        text: `${rows.length} conversations.`,
        data: rows.map((row) => conversationOut(ctx, nameOf, row)),
      };
    },
  }),
  defineTool({
    name: "get_conversation",
    title: "Read a conversation",
    description:
      'Returns one conversation with all its messages, oldest first. `from` is "customer" or the team member\'s name.',
    write: false,
    input: z.object({ number }),
    async run(ctx, input) {
      const [found, nameOf] = await Promise.all([
        getConversation(ctx.db, ctx.actor, input.number),
        namer(ctx),
      ]);
      return {
        text: `#${input.number}: ${found.conversation.subject}. ${link(ctx, input.number)}`,
        data: {
          ...conversationOut(ctx, nameOf, found.conversation),
          messages: found.messages.map((item) => messageOut(ctx, nameOf, item)),
        },
      };
    },
  }),
  defineTool({
    name: "reply",
    title: "Answer a customer",
    description:
      "Sends an answer to the customer as the person. It shows live in the chat widget, and goes out by e-mail when the customer wrote by e-mail or left an address and has the widget closed. A Messenger, Instagram or WhatsApp chat gets the answer there, until `agentsCanReplyUntil`. Write plain text; the customer sees it as is. Pass close: true when the answer settles the question. The first answer takes an unassigned conversation.",
    write: true,
    input: z.object({
      number,
      text: z.string().min(1).max(MAX_BODY),
      close: z.boolean().optional(),
    }),
    async run(ctx, input) {
      const sent = await replyToConversation(ctx.db, ctx.actor, {
        number: input.number,
        body: input.text,
        close: input.close,
        via: ctx.actor.clientName,
      });
      const how = sent.emailed
        ? `It went out by e-mail to ${sent.conversation.customerEmail}.`
        : isChannelKind(sent.conversation.channel)
          ? `It went out on ${CHANNEL_NAMES[sent.conversation.channel]}.`
          : "It shows in the customer's chat widget.";
      return {
        text: `Answered #${input.number}${input.close ? " and closed it" : ""}. ${how} ${link(ctx, input.number)}`,
      };
    },
  }),
  defineTool({
    name: "update_conversation",
    title: "Close, reopen or assign",
    description:
      'Changes a conversation\'s status (open or closed) or assignee ("me", "none", a name or an e-mail). Give only what changes.',
    write: true,
    input: z.object({
      number,
      status: z.enum(["open", "closed"]).optional(),
      assignee: z.string().min(1).max(320).optional(),
    }),
    async run(ctx, input) {
      const assigneeId =
        input.assignee === undefined
          ? undefined
          : await resolvePerson(ctx, input.assignee);
      const row = await updateConversation(ctx.db, ctx.actor, {
        number: input.number,
        status: input.status,
        assigneeId,
      });
      const nameOf = await namer(ctx);
      return {
        text: `Changed #${row.number}. ${link(ctx, row.number)}`,
        data: conversationOut(ctx, nameOf, row),
      };
    },
  }),
];
