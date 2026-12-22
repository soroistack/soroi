import type { MessageView } from "~/features/messages/server/service";
import type { Actor } from "~/platform/actor";
import type { Db } from "~/platform/db";
import { TRPCError } from "@trpc/server";
import { z } from "zod/v4";
import { normalizeChannelName } from "~/features/channels/channel-name";
import {
  browseChannels,
  openDirect,
  sidebar,
} from "~/features/channels/server/service";
import { emojiUrl } from "~/features/emojis/emoji-name";
import { setReaction } from "~/features/emojis/server/reactions";
import { listEmojis } from "~/features/emojis/server/service";
import { fileUrl } from "~/features/files/file-kind";
import {
  displayName,
  workspaceMembers,
} from "~/features/members/server/members";
import { decodeMentions } from "~/features/messages/mentions";
import {
  getThread,
  listMessages,
  sendMessage,
} from "~/features/messages/server/service";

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

const channelLink = (ctx: ToolContext, channelId: string) =>
  `${ctx.baseUrl}/c/${channelId}`;

/** A channel by id, by name with or without "#", or a direct message by a person's name or e-mail. */
async function resolveChannel(ctx: ToolContext, ref: string) {
  const text = ref.trim();
  const channels = await browseChannels(ctx.db, ctx.actor);
  const byId = channels.find((item) => item.id === text);
  if (byId) return byId.id;
  const name = normalizeChannelName(text);
  const byName = channels.find((item) => item.name === name);
  if (byName && !text.startsWith("@")) return byName.id;
  const { directs } = await sidebar(ctx.db, ctx.actor);
  if (directs.some((item) => item.id === text)) return text;
  const person = await resolvePerson(ctx, text.replace(/^@/, ""));
  if (person) return (await openDirect(ctx.db, ctx.actor, person)).id;
  throw new TRPCError({
    code: "NOT_FOUND",
    message: `No channel or person "${ref}". Call list_channels for the names.`,
  });
}

async function resolvePerson(ctx: ToolContext, text: string) {
  const wanted = text.trim().toLowerCase();
  if (!wanted) return null;
  const members = await workspaceMembers(ctx.db, ctx.actor.workspaceId);
  const found =
    members.find((m) => m.email.toLowerCase() === wanted) ??
    members.find((m) => m.name.trim().toLowerCase() === wanted) ??
    members.find((m) => m.email.split("@")[0]!.toLowerCase() === wanted);
  return found?.userId ?? null;
}

async function namer(ctx: ToolContext) {
  const members = await workspaceMembers(ctx.db, ctx.actor.workspaceId);
  const names = new Map(members.map((m) => [m.userId, displayName(m)]));
  return (userId: string) => names.get(userId) ?? "Former member";
}

function messageOut(
  ctx: ToolContext,
  nameOf: (userId: string) => string,
  item: MessageView,
) {
  return {
    id: item.id,
    author: item.botName ?? nameOf(item.authorId),
    ...(item.botName ? { bot: true } : {}),
    at: item.createdAt.toISOString(),
    text: item.deleted ? "(deleted)" : decodeMentions(item.body, nameOf),
    ...(item.editedAt ? { edited: true } : {}),
    ...(item.via ? { via: item.via } : {}),
    ...(item.parentId ? {} : { replies: item.replyCount }),
    ...(item.reactions.length
      ? {
          reactions: item.reactions.map((reaction) => ({
            emoji: reaction.emoji,
            by: reaction.userIds.map(nameOf),
          })),
        }
      : {}),
    ...(item.attachments.length
      ? {
          files: item.attachments.map((file) => ({
            name: file.name,
            type: file.type,
            url: `${ctx.baseUrl}${fileUrl(file)}`,
          })),
        }
      : {}),
  };
}

export const tools: McpTool[] = [
  defineTool({
    name: "list_channels",
    title: "List channels",
    description:
      "Lists the workspace's channels and the person's direct messages, with unread state. `notices` counts unread mentions, direct messages and replies in their threads.",
    write: false,
    input: z.object({}),
    async run(ctx) {
      const nameOf = await namer(ctx);
      const [all, mine] = await Promise.all([
        browseChannels(ctx.db, ctx.actor),
        sidebar(ctx.db, ctx.actor),
      ]);
      const state = new Map(
        [...mine.channels, ...mine.directs].map((item) => [item.id, item]),
      );
      const channels = all
        .filter((item) => !item.archivedAt)
        .map((item) => ({
          id: item.id,
          name: `#${item.name}`,
          topic: item.topic || undefined,
          joined: item.joined,
          unread: state.get(item.id)?.unread ?? false,
          notices: state.get(item.id)?.notices ?? 0,
          url: channelLink(ctx, item.id),
        }));
      const directs = mine.directs.map((item) => ({
        id: item.id,
        with: item.people.map(nameOf).join(", "),
        unread: item.unread,
        notices: item.notices,
        url: channelLink(ctx, item.id),
      }));
      return {
        text: `${channels.length} channels and ${directs.length} direct messages.`,
        data: { channels, directs },
      };
    },
  }),
  defineTool({
    name: "read_messages",
    title: "Read messages",
    description:
      "Reads the newest messages of a channel or direct message, oldest first, or one thread with `thread`. `channel` is an id, a name like #general, or a person's name or e-mail for the direct message with them. Pass `before` from an earlier answer to read older messages.",
    write: false,
    input: z.object({
      channel: z
        .string()
        .min(1)
        .describe("Channel id, #name, or a person's name or e-mail"),
      thread: z
        .uuid()
        .optional()
        .describe("The id of a thread's first message"),
      limit: z.number().int().min(1).max(200).optional(),
      before: z.number().int().positive().optional(),
    }),
    async run(ctx, input) {
      const nameOf = await namer(ctx);
      const channelId = await resolveChannel(ctx, input.channel);
      if (input.thread) {
        const thread = await getThread(ctx.db, ctx.actor, input.thread);
        if (thread.root.channelId !== channelId)
          throw new TRPCError({
            code: "NOT_FOUND",
            message: "No such thread in this channel.",
          });
        return {
          text: `A thread with ${thread.replies.length} replies. ${channelLink(ctx, channelId)}?thread=${thread.root.id}`,
          data: {
            root: messageOut(ctx, nameOf, thread.root),
            replies: thread.replies.map((item) =>
              messageOut(ctx, nameOf, item),
            ),
          },
        };
      }
      const page = await listMessages(ctx.db, ctx.actor, {
        channelId,
        cursor: input.before,
        limit: input.limit ?? 50,
      });
      return {
        text: `${page.messages.length} messages. ${channelLink(ctx, channelId)}${page.olderCursor ? ` Older messages: before=${page.olderCursor}.` : ""}`,
        data: {
          messages: page.messages.map((item) => messageOut(ctx, nameOf, item)),
          before: page.olderCursor,
        },
      };
    },
  }),
  defineTool({
    name: "post_message",
    title: "Post a message",
    description:
      'Posts a message as the person. `channel` is an id, a name like #general, or a person\'s name or e-mail for a direct message. Pass `thread` to reply in a thread. Mention people with @ and their name or e-mail. Formatting: **bold**, _italic_, ~~strike~~, `code`, ``` blocks, [text](https://link), lines that start with "> ", "- " or "1. ", and workspace emojis as :name: (see list_emojis). No headings, tables or nested lists; a single * is plain text. The message shows which agent wrote it.',
    write: true,
    input: z.object({
      channel: z
        .string()
        .min(1)
        .describe("Channel id, #name, or a person's name or e-mail"),
      text: z.string().min(1).max(8000),
      thread: z
        .uuid()
        .optional()
        .describe("The id of a thread's first message"),
    }),
    async run(ctx, input) {
      const channelId = await resolveChannel(ctx, input.channel);
      const sent = await sendMessage(ctx.db, ctx.actor, {
        channelId,
        parentId: input.thread ?? null,
        body: input.text,
        via: ctx.actor.clientName,
      });
      const nameOf = await namer(ctx);
      const url = `${channelLink(ctx, channelId)}${input.thread ? `?thread=${input.thread}` : ""}`;
      return {
        text: `Posted. ${url}`,
        data: messageOut(ctx, nameOf, sent),
      };
    },
  }),
  defineTool({
    name: "list_emojis",
    title: "List emojis",
    description:
      "Lists the workspace's own emojis. Use them in messages and reactions as :name:. Standard emojis like 👍 need no list.",
    write: false,
    input: z.object({}),
    async run(ctx) {
      const nameOf = await namer(ctx);
      const emojis = await listEmojis(ctx.db, ctx.actor.workspaceId);
      return {
        text: `${emojis.length} workspace emojis.`,
        data: emojis.map((item) => ({
          name: `:${item.name}:`,
          by: nameOf(item.creatorId),
          url: `${ctx.baseUrl}${emojiUrl(item)}`,
        })),
      };
    },
  }),
  defineTool({
    name: "add_reaction",
    title: "React to a message",
    description:
      "Reacts to a message as the person with one emoji: a standard one like 👍 or a workspace emoji as :name: (see list_emojis). Pass `remove: true` to take the reaction back. Message ids come from read_messages.",
    write: true,
    input: z.object({
      message: z.uuid().describe("The message id"),
      emoji: z.string().min(1).max(64).describe("Like 👍 or :party:"),
      remove: z.boolean().optional(),
    }),
    async run(ctx, input) {
      const reactions = await setReaction(ctx.db, ctx.actor, {
        messageId: input.message,
        emoji: input.emoji,
        on: !input.remove,
      });
      const nameOf = await namer(ctx);
      return {
        text: input.remove ? "Reaction removed." : "Reacted.",
        data: reactions.map((reaction) => ({
          emoji: reaction.emoji,
          by: reaction.userIds.map(nameOf),
        })),
      };
    },
  }),
];
