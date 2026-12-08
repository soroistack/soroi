import type { Actor } from "~/features/groups/server/access";
import type { FeedPost } from "~/features/posts/server/service";
import type { DbOrTx } from "~/platform/db";
import { z } from "zod/v4";
import { listGroups } from "~/features/groups/server/service";
import { REACTIONS } from "~/features/posts/server/schema";
import {
  addComment,
  createPost,
  getPost,
  listFeed,
  MAX_COMMENT,
  MAX_TEXT,
  toggleReaction,
} from "~/features/posts/server/service";

// The person and agent behind one MCP call, from Account's relay token.
export interface McpActor extends Actor {
  canWrite: boolean;
}

export interface ToolContext {
  db: DbOrTx;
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

function defineTool<TInput>(tool: McpTool<TInput>) {
  return tool as McpTool;
}

const fail = (text: string): ToolOutput => ({ isError: true, text });
const postUrl = (ctx: ToolContext, id: string) => `${ctx.baseUrl}/p/${id}`;
const feedUrl = (ctx: ToolContext, groupId?: string) =>
  groupId ? `${ctx.baseUrl}/?group=${groupId}` : `${ctx.baseUrl}/`;

const groupRef = z.string().min(1).describe("The group id, or its exact name.");

async function findGroups(ctx: ToolContext, refs: string[]) {
  const groups = await listGroups(ctx.db, ctx.actor);
  const found: typeof groups = [];
  const missing: string[] = [];
  for (const ref of refs) {
    const wanted = ref.trim().toLowerCase();
    const hit =
      groups.find((row) => row.id === ref.trim()) ??
      groups.find((row) => row.name.toLowerCase() === wanted);
    if (hit) found.push(hit);
    else missing.push(ref);
  }
  return { found, missing, all: groups };
}

// What an agent needs to talk about a post. Files need a session, so the post link stands in for them.
function postData(ctx: ToolContext, item: FeedPost) {
  return {
    id: item.id,
    url: postUrl(ctx, item.id),
    author: item.isMine ? "you" : item.author.name,
    sharedAt: item.createdAt.toISOString(),
    text: item.text || null,
    groups: item.groups.map((row) => row.name),
    link: item.link
      ? {
          url: item.link.url,
          site: item.link.siteName,
          title: item.link.title,
          description: item.link.description,
          by: item.link.author,
          video: item.link.isVideo,
        }
      : null,
    file: item.media
      ? { kind: item.media.animated ? "animated image" : item.media.kind }
      : null,
    reactions: Object.fromEntries(
      item.reactions.map((row) => [row.emoji, row.names]),
    ),
    comments: item.comments.map((row) => ({
      by: row.isMine ? "you" : row.author.name,
      at: row.createdAt.toISOString(),
      text: row.text,
    })),
  };
}

export const tools: McpTool[] = [
  defineTool({
    name: "list_groups",
    title: "List groups",
    description:
      "Lists the person's Feed groups with their member count and the time of the newest post.",
    write: false,
    input: z.object({}),
    async run(ctx) {
      const groups = await listGroups(ctx.db, ctx.actor);
      return {
        text: groups.length
          ? `${groups.length} group${groups.length === 1 ? "" : "s"}.`
          : "No groups yet. The person makes one in Soroi Feed.",
        data: groups.map((row) => ({
          id: row.id,
          name: row.name,
          members: row.memberCount,
          youOwnIt: row.role === "owner",
          lastPostAt: row.lastPostAt?.toISOString() ?? null,
          url: feedUrl(ctx, row.id),
        })),
      };
    },
  }),

  defineTool({
    name: "list_feed",
    title: "List the feed",
    description:
      "Lists the newest posts shared to the person's groups, newest first, with link cards, reactions and comments. Give a group to see only its posts.",
    write: false,
    input: z.object({
      group: groupRef.optional(),
      limit: z.number().int().min(1).max(30).default(10),
    }),
    async run(ctx, input) {
      let groupId: string | undefined;
      if (input.group) {
        const { found } = await findGroups(ctx, [input.group]);
        if (!found[0])
          return fail(`No group "${input.group}". Call list_groups.`);
        groupId = found[0].id;
      }
      const page = await listFeed(ctx.db, ctx.actor, {
        groupId,
        limit: input.limit,
      });
      return {
        text: page.posts.length
          ? `${page.posts.length} newest posts. Feed: ${feedUrl(ctx, groupId)}`
          : "Nothing shared yet.",
        data: page.posts.map((item) => postData(ctx, item)),
      };
    },
  }),

  defineTool({
    name: "get_post",
    title: "Read a post",
    description: "Reads one post with all its comments and reactions.",
    write: false,
    input: z.object({ postId: z.uuid() }),
    async run(ctx, input) {
      const { post } = await getPost(ctx.db, ctx.actor, input.postId);
      return { text: postUrl(ctx, post.id), data: postData(ctx, post) };
    },
  }),

  defineTool({
    name: "share_link",
    title: "Share a link",
    description:
      "Shares a link (Instagram, TikTok, X, YouTube, Reddit or any article) to one or more of the person's groups, with an optional caption. Feed makes the preview card itself.",
    write: true,
    input: z.object({
      url: z.url().max(2048),
      groups: z.array(groupRef).min(1).max(20),
      text: z
        .string()
        .max(MAX_TEXT)
        .optional()
        .describe("A caption in the person's own words."),
    }),
    async run(ctx, input) {
      const { found, missing, all } = await findGroups(ctx, input.groups);
      if (missing.length)
        return fail(
          `No group ${missing.map((ref) => `"${ref}"`).join(", ")}. The groups are: ${all.map((row) => row.name).join(", ") || "none"}.`,
        );
      const made = await createPost(ctx.db, ctx.actor, {
        groupIds: found.map((row) => row.id),
        url: input.url,
        text: input.text,
      });
      const { post: item } = await getPost(ctx.db, ctx.actor, made.id);
      return {
        text: `Shared to ${found.map((row) => row.name).join(", ")}: ${postUrl(ctx, made.id)}`,
        data: postData(ctx, item),
      };
    },
  }),

  defineTool({
    name: "add_comment",
    title: "Comment on a post",
    description: "Adds a comment under a post, as the person.",
    write: true,
    input: z.object({
      postId: z.uuid(),
      text: z.string().min(1).max(MAX_COMMENT),
    }),
    async run(ctx, input) {
      await addComment(ctx.db, ctx.actor, input.postId, input.text);
      return { text: `Commented: ${postUrl(ctx, input.postId)}` };
    },
  }),

  defineTool({
    name: "react",
    title: "React to a post",
    description: `Adds a reaction to a post, or takes it back when the person already gave it. One of ${REACTIONS.join(" ")}.`,
    write: true,
    input: z.object({ postId: z.uuid(), emoji: z.enum(REACTIONS) }),
    async run(ctx, input) {
      const result = await toggleReaction(
        ctx.db,
        ctx.actor,
        input.postId,
        input.emoji,
      );
      return {
        text: `${result.on ? "Reacted" : "Took back"} ${input.emoji}: ${postUrl(ctx, input.postId)}`,
      };
    },
  }),
];
