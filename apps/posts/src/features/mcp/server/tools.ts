import type { DbOrTx } from "~/platform/db";
import { z } from "zod/v4";
import { looseCopySchema, normalizeCopy } from "~/features/copies/copy";
import { DESIGN_GUIDE } from "~/features/designs/design-guide";
import { inputSpecSchema, normalizeSpec } from "~/features/designs/spec";
import { languageInputSchema } from "~/features/languages/language";
import {
  createLanguage,
  getLanguage,
  listLanguages,
  updateLanguage,
} from "~/features/languages/server/service";
import {
  createPostType,
  listPostTypes,
} from "~/features/post-types/server/service";
import { postFieldsSchema } from "~/features/posts/post-fields";
import { editDesign } from "~/features/posts/server/history";
import {
  addCopies,
  addDesigns,
  createPost,
  getPost,
  deleteCopy,
  deleteDesign,
  listPosts,
  pick,
  updateCopy,
  updatePost,
} from "~/features/posts/server/service";

// The person and agent behind one MCP call, from Account's relay token.
export interface McpActor {
  userId: string;
  workspaceId: string;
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

const postUrl = (ctx: ToolContext, id: string) => `${ctx.baseUrl}/p/${id}`;
const notFound: ToolOutput = {
  isError: true,
  text: "No such post in this workspace.",
};

async function detailFor(ctx: ToolContext, postId: string) {
  return getPost(ctx.db, ctx.actor.workspaceId, postId);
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
    name: "list_posts",
    title: "List posts",
    description:
      "Lists the posts of the workspace, newest first, with the picked copy.",
    write: false,
    input: z.object({}),
    run: async (ctx) => {
      const { posts } = await listPosts(ctx.db, ctx.actor.workspaceId);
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
      designs: z.array(inputSpecSchema).min(1).max(8),
      copies: z.array(looseCopySchema).min(1).max(8),
    }),
    run: async (ctx, input) => {
      const { designs, copies, ...fields } = input;
      if (
        fields.languageId &&
        !(await getLanguage(ctx.db, ctx.actor.workspaceId, fields.languageId))
      ) {
        return { isError: true, text: "No such design language." };
      }
      const row = await createPost(ctx.db, {
        ...fields,
        workspaceId: ctx.actor.workspaceId,
        userId: ctx.actor.userId,
      });
      await addDesigns(
        ctx.db,
        row.id,
        designs.map((spec) => normalizeSpec(spec)),
      );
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
      designs: z.array(inputSpecSchema).min(1).max(8),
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
        input.designs.map((spec) => normalizeSpec(spec)),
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
  defineTool({
    name: "update_design",
    title: "Change a design",
    description:
      "Replaces one design in place: move, add or remove elements, change text styles, lay out other sizes in `sizes`. Send the whole spec from get_post with your changes, keeping element ids. To keep the original, use add_designs with based_on instead.",
    write: true,
    input: z.object({
      post_id: z.uuid(),
      design_id: z.uuid(),
      spec: inputSpecSchema,
    }),
    run: async (ctx, input) => {
      if (!(await detailFor(ctx, input.post_id))) return notFound;
      // An undo step, so the team can take the change back in the editor.
      const state = await editDesign(ctx.db, input.post_id, input.design_id, {
        spec: normalizeSpec(input.spec),
      });
      return state
        ? { text: "Design changed. The team can undo it in the editor." }
        : { isError: true, text: "No such design on this post." };
    },
  }),
  defineTool({
    name: "delete_design",
    title: "Delete a design",
    description: "Deletes one design of a post.",
    write: true,
    input: z.object({ post_id: z.uuid(), design_id: z.uuid() }),
    run: async (ctx, input) => {
      if (!(await detailFor(ctx, input.post_id))) return notFound;
      await deleteDesign(ctx.db, input.post_id, input.design_id);
      return { text: "Design deleted." };
    },
  }),
  defineTool({
    name: "update_copy",
    title: "Change a copy",
    description:
      "Replaces one copy (headline, body, cta, kicker, points) in place. Every design shows the picked copy.",
    write: true,
    input: z.object({
      post_id: z.uuid(),
      copy_id: z.uuid(),
      copy: looseCopySchema,
    }),
    run: async (ctx, input) => {
      if (!(await detailFor(ctx, input.post_id))) return notFound;
      const row = await updateCopy(
        ctx.db,
        input.post_id,
        input.copy_id,
        normalizeCopy(input.copy),
      );
      return row
        ? { text: "Copy changed." }
        : { isError: true, text: "No such copy on this post." };
    },
  }),
  defineTool({
    name: "delete_copy",
    title: "Delete a copy",
    description: "Deletes one copy of a post.",
    write: true,
    input: z.object({ post_id: z.uuid(), copy_id: z.uuid() }),
    run: async (ctx, input) => {
      if (!(await detailFor(ctx, input.post_id))) return notFound;
      await deleteCopy(ctx.db, input.post_id, input.copy_id);
      return { text: "Copy deleted." };
    },
  }),
  defineTool({
    name: "list_languages",
    title: "List design languages",
    description:
      "Lists the design languages of the workspace: colors, fonts, corners, footer, voice and rules.",
    write: false,
    input: z.object({}),
    run: async (ctx) => {
      const languages = await listLanguages(ctx.db, ctx.actor.workspaceId);
      return {
        text:
          languages.length === 0
            ? "No design languages yet."
            : `${languages.length} design languages.`,
        data: languages,
      };
    },
  }),
  defineTool({
    name: "set_post_language",
    title: "Set a post's design language",
    description:
      "Sets the design language a post renders in, or null for none. All its designs restyle at once.",
    write: true,
    input: z.object({ post_id: z.uuid(), language_id: z.uuid().nullable() }),
    run: async (ctx, input) => {
      if (!(await detailFor(ctx, input.post_id))) return notFound;
      if (
        input.language_id &&
        !(await getLanguage(ctx.db, ctx.actor.workspaceId, input.language_id))
      ) {
        return { isError: true, text: "No such design language." };
      }
      await updatePost(ctx.db, ctx.actor.workspaceId, input.post_id, {
        languageId: input.language_id,
      });
      return { text: "Design language set." };
    },
  }),
  defineTool({
    name: "save_language",
    title: "Create or change a design language",
    description:
      "Creates a design language, or replaces one when language_id is given. Use it to capture a brand: colors, headline and body font, corner radius (px at 1080 wide), footer line, voice and rules.",
    write: true,
    input: z.object({
      language_id: z.uuid().optional(),
      language: languageInputSchema,
    }),
    run: async (ctx, input) => {
      if (input.language_id) {
        const row = await updateLanguage(
          ctx.db,
          ctx.actor.workspaceId,
          input.language_id,
          input.language,
        );
        return row
          ? { text: "Design language changed.", data: { id: row.id } }
          : { isError: true, text: "No such design language." };
      }
      const created = await createLanguage(
        ctx.db,
        ctx.actor.workspaceId,
        input.language,
      );
      return {
        text: `Created design language "${created.name}".`,
        data: { id: created.id, url: `${ctx.baseUrl}/languages/${created.id}` },
      };
    },
  }),
  defineTool({
    name: "list_post_types",
    title: "List post types",
    description:
      "Lists the brand's saved post types: recurring kinds of post a design can start from. Pass language_id for the ones a post in that language can use. Each has a full spec you can copy into add_designs and change.",
    write: false,
    input: z.object({ language_id: z.uuid().nullable().optional() }),
    run: async (ctx, input) => {
      const rows = await listPostTypes(
        ctx.db,
        ctx.actor.workspaceId,
        input.language_id,
      );
      return {
        text:
          rows.length === 0
            ? "No post types yet."
            : `${rows.length} post types.`,
        data: rows.map((row) => ({
          id: row.id,
          name: row.name,
          language_id: row.languageId,
          spec: row.spec,
        })),
      };
    },
  }),
  defineTool({
    name: "save_post_type",
    title: "Save a post type",
    description:
      "Saves a design as a post type of a design language (or for every post when language_id is null), so the brand can start new designs from it.",
    write: true,
    input: z.object({
      name: z.string().trim().min(1).max(40),
      language_id: z.uuid().nullable(),
      spec: inputSpecSchema,
    }),
    run: async (ctx, input) => {
      if (
        input.language_id &&
        !(await getLanguage(ctx.db, ctx.actor.workspaceId, input.language_id))
      ) {
        return { isError: true, text: "No such design language." };
      }
      const row = await createPostType(ctx.db, {
        workspaceId: ctx.actor.workspaceId,
        languageId: input.language_id,
        name: input.name,
        spec: normalizeSpec(input.spec),
      });
      return { text: `Saved post type "${row.name}".`, data: { id: row.id } };
    },
  }),
];
