import type { TokenActor } from "~/features/api-tokens/server/service";
import type { DbOrTx } from "~/platform/db";
import { z } from "zod/v4";
import { looseCopySchema, normalizeCopy } from "~/features/copies/copy";
import { DESIGN_GUIDE } from "~/features/designs/design-guide";
import { looseSpecSchema, normalizeSpec } from "~/features/designs/spec";
import { getLanguage } from "~/features/languages/server/service";
import { postFieldsSchema } from "~/features/posts/post-fields";
import {
  addCopies,
  addDesigns,
  createPost,
  getPost,
  listOpenRequests,
  listPosts,
  pick,
} from "~/features/posts/server/service";

export interface ToolContext {
  db: DbOrTx;
  token: TokenActor;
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

const postUrl = (ctx: ToolContext, id: string) => `${ctx.baseUrl}/p/${id}`;
const notFound: ToolOutput = {
  isError: true,
  text: "No such post in this workspace.",
};

async function detailFor(ctx: ToolContext, postId: string) {
  return getPost(ctx.db, ctx.token.workspaceId, postId);
}

export const tools: McpTool[] = [
  defineTool({
    name: "get_design_guide",
    title: "Design guide",
    description:
      "Returns the design spec fields, fonts, export sizes and copy rules. Read it before you add designs or copies.",
    write: false,
    input: z.object({}),
    run: async () => ({ text: DESIGN_GUIDE }),
  }),
  defineTool({
    name: "list_requests",
    title: "Open requests",
    description:
      'Lists the work the team asked for in the app, oldest first, with the brief, the base design and the copies. Answer each one: kind "designs" needs add_designs (about 4 designs) and add_copies (about 4 copies); "variants" needs add_designs with based_on set to base_design.id (3 variants that follow the instruction); "copies" needs add_copies (3 new copies). Answering closes the request.',
    write: false,
    input: z.object({}),
    run: async (ctx) => {
      const requests = await listOpenRequests(ctx.db, ctx.token.workspaceId);
      return {
        text:
          requests.length === 0
            ? "No open requests."
            : `${requests.length} open requests. Read get_design_guide first.`,
        data: requests.map((item) => ({
          ...item,
          url: postUrl(ctx, item.post_id),
        })),
      };
    },
  }),
  defineTool({
    name: "list_posts",
    title: "List posts",
    description:
      "Lists the posts of the workspace, newest first, with the picked copy.",
    write: false,
    input: z.object({}),
    run: async (ctx) => {
      const { posts } = await listPosts(ctx.db, ctx.token.workspaceId);
      return {
        text: posts.length === 0 ? "No posts yet." : `${posts.length} posts.`,
        data: posts.map((row) => ({
          id: row.id,
          title: row.title,
          brand: row.brand,
          ready: row.ready,
          designs: row.designCount,
          headline: row.copy?.headline ?? null,
          url: postUrl(ctx, row.id),
        })),
      };
    },
  }),
  defineTool({
    name: "get_post",
    title: "Get post",
    description:
      "Returns a post with its brief, all designs (newest round first), all copies and what the team picked.",
    write: false,
    input: z.object({ post_id: z.uuid() }),
    run: async (ctx, input) => {
      const detail = await detailFor(ctx, input.post_id);
      if (!detail) return notFound;
      const { post } = detail;
      return {
        text: `${post.title}: ${detail.designs.length} designs, ${detail.copies.length} copies. Open ${postUrl(ctx, post.id)}`,
        data: {
          post: {
            id: post.id,
            title: post.title,
            brand: post.brand,
            brief: post.brief,
            link: post.link,
            picked_design_id: post.pickedDesignId,
            picked_copy_id: post.pickedCopyId,
            request: post.request,
            language: detail.language,
          },
          designs: detail.designs.map((row) => ({
            id: row.id,
            round: row.round,
            instruction: row.instruction,
            spec: row.spec,
          })),
          copies: detail.copies.map((row) => ({
            id: row.id,
            headline: row.headline,
            body: row.body,
            cta: row.cta,
          })),
        },
      };
    },
  }),
  defineTool({
    name: "create_post",
    title: "Create post",
    description:
      "Creates a post from a brief with your first round: about 4 different designs and 4 copies (see get_design_guide).",
    write: true,
    input: postFieldsSchema.extend({
      designs: z.array(looseSpecSchema).min(1).max(8),
      copies: z.array(looseCopySchema).min(1).max(8),
    }),
    run: async (ctx, input) => {
      const { designs, copies, ...fields } = input;
      if (
        fields.languageId &&
        !(await getLanguage(ctx.db, ctx.token.workspaceId, fields.languageId))
      ) {
        return { isError: true, text: "No such design language." };
      }
      const row = await createPost(ctx.db, {
        ...fields,
        workspaceId: ctx.token.workspaceId,
        userId: ctx.token.userId,
      });
      await addDesigns(ctx.db, row.id, designs.map(normalizeSpec));
      await addCopies(ctx.db, row.id, copies.map(normalizeCopy));
      return {
        text: `Created "${row.title}". The team picks a design and a copy at ${postUrl(ctx, row.id)}`,
        data: { id: row.id, url: postUrl(ctx, row.id) },
      };
    },
  }),
  defineTool({
    name: "add_designs",
    title: "Add designs",
    description:
      "Adds one round of designs to a post. Set based_on to the design you iterated from and note to what you changed.",
    write: true,
    input: z.object({
      post_id: z.uuid(),
      designs: z.array(looseSpecSchema).min(1).max(8),
      based_on: z.uuid().optional(),
      note: z.string().max(500).optional(),
    }),
    run: async (ctx, input) => {
      const detail = await detailFor(ctx, input.post_id);
      if (!detail) return notFound;
      if (
        input.based_on &&
        !detail.designs.some((row) => row.id === input.based_on)
      ) {
        return {
          isError: true,
          text: "based_on is not a design of this post.",
        };
      }
      const ids = await addDesigns(
        ctx.db,
        input.post_id,
        input.designs.map(normalizeSpec),
        {
          parentId: input.based_on ?? null,
          instruction: input.note ?? null,
        },
      );
      return {
        text: `Added ${ids.length} designs. ${postUrl(ctx, input.post_id)}`,
        data: { ids },
      };
    },
  }),
  defineTool({
    name: "add_copies",
    title: "Add copies",
    description:
      "Adds copy variants (headline, body, button text) to a post. Each copy works with every design.",
    write: true,
    input: z.object({
      post_id: z.uuid(),
      copies: z.array(looseCopySchema).min(1).max(8),
    }),
    run: async (ctx, input) => {
      if (!(await detailFor(ctx, input.post_id))) return notFound;
      const ids = await addCopies(
        ctx.db,
        input.post_id,
        input.copies.map(normalizeCopy),
      );
      return { text: `Added ${ids.length} copies.`, data: { ids } };
    },
  }),
  defineTool({
    name: "pick",
    title: "Pick design and copy",
    description:
      "Picks the design and/or copy the post exports with. Usually the team picks in the app.",
    write: true,
    input: z.object({
      post_id: z.uuid(),
      design_id: z.uuid().optional(),
      copy_id: z.uuid().optional(),
    }),
    run: async (ctx, input) => {
      if (!(await detailFor(ctx, input.post_id))) return notFound;
      const ok = await pick(ctx.db, input.post_id, {
        designId: input.design_id,
        copyId: input.copy_id,
      });
      return ok
        ? { text: `Picked. Export at ${postUrl(ctx, input.post_id)}/export` }
        : { isError: true, text: "No such design or copy on this post." };
    },
  }),
];
