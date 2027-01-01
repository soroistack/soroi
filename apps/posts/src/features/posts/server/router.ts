import type { DbOrTx } from "~/platform/db";
import { TRPCError } from "@trpc/server";
import { z } from "zod/v4";
import { copyInputSchema } from "~/features/copies/copy";
import { blankDesign } from "~/features/designs/blank";
import { designSpecSchema, normalizeSpec } from "~/features/designs/spec";
import { getLanguage } from "~/features/languages/server/service";
import { getPostType } from "~/features/post-types/server/service";
import { postFieldsSchema } from "~/features/posts/post-fields";
import {
  editDesign,
  historyState,
  stepDesign,
} from "~/features/posts/server/history";
import {
  createPost,
  deleteCopy,
  deletePost,
  addCopies,
  addDesigns,
  deleteDesign,
  duplicateDesign,
  getPost,
  listPosts,
  pick,
  updateCopy,
  updatePost,
} from "~/features/posts/server/service";
import { createTRPCRouter, memberProcedure } from "~/platform/trpc";

const postId = z.object({ postId: z.uuid() });

async function step(
  ctx: { db: DbOrTx; workspace: { id: string } },
  input: { postId: string; designId: string },
  from: "undo" | "redo",
) {
  await requirePost(ctx.db, ctx.workspace.id, input.postId);
  const result = await stepDesign(ctx.db, input.postId, input.designId, from);
  if (!result)
    throw new TRPCError({ code: "NOT_FOUND", message: "No such design." });
  return result;
}

async function requirePost(db: DbOrTx, workspaceId: string, id: string) {
  const detail = await getPost(db, workspaceId, id);
  if (!detail)
    throw new TRPCError({ code: "NOT_FOUND", message: "No such post." });
  return detail;
}

// A post may only use a design language of its own workspace.
async function checkLanguage(
  db: DbOrTx,
  workspaceId: string,
  languageId: string | null,
) {
  if (languageId && !(await getLanguage(db, workspaceId, languageId))) {
    throw new TRPCError({
      code: "NOT_FOUND",
      message: "No such design language.",
    });
  }
}

export const postsRouter = createTRPCRouter({
  list: memberProcedure.query(({ ctx }) => listPosts(ctx.db, ctx.workspace.id)),

  get: memberProcedure.input(postId).query(async ({ ctx, input }) => {
    const detail = await getPost(ctx.db, ctx.workspace.id, input.postId);
    if (!detail)
      throw new TRPCError({ code: "NOT_FOUND", message: "No such post." });
    return detail;
  }),

  // Creates an empty post. Designs come from the team's agent over MCP, or from a layout by hand.
  create: memberProcedure
    .input(postFieldsSchema.extend({ id: z.uuid().optional() }))
    .mutation(async ({ ctx, input }) => {
      await checkLanguage(ctx.db, ctx.workspace.id, input.languageId);
      const row = await createPost(ctx.db, {
        ...input,
        workspaceId: ctx.workspace.id,
        userId: ctx.user.id,
      });
      return { id: row.id };
    }),

  update: memberProcedure
    .input(postId.extend(postFieldsSchema.shape))
    .mutation(async ({ ctx, input: { postId: id, ...fields } }) => {
      await checkLanguage(ctx.db, ctx.workspace.id, fields.languageId);
      const row = await updatePost(ctx.db, ctx.workspace.id, id, fields);
      if (!row)
        throw new TRPCError({ code: "NOT_FOUND", message: "No such post." });
    }),

  setLanguage: memberProcedure
    .input(postId.extend({ languageId: z.uuid().nullable() }))
    .mutation(async ({ ctx, input }) => {
      await checkLanguage(ctx.db, ctx.workspace.id, input.languageId);
      const row = await updatePost(ctx.db, ctx.workspace.id, input.postId, {
        languageId: input.languageId,
      });
      if (!row)
        throw new TRPCError({ code: "NOT_FOUND", message: "No such post." });
    }),

  delete: memberProcedure
    .input(postId)
    .mutation(({ ctx, input }) =>
      deletePost(ctx.db, ctx.workspace.id, input.postId),
    ),

  pick: memberProcedure
    .input(
      postId.extend({
        designId: z.uuid().optional(),
        copyId: z.uuid().optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const detail = await getPost(ctx.db, ctx.workspace.id, input.postId);
      if (!detail || !(await pick(ctx.db, input.postId, input))) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "No such design or copy.",
        });
      }
    }),

  // Undo state for the editor's buttons. It outlives the page, so undo works after you come back.
  designHistory: memberProcedure
    .input(postId.extend({ designId: z.uuid() }))
    .query(async ({ ctx, input }) => {
      await requirePost(ctx.db, ctx.workspace.id, input.postId);
      return historyState(ctx.db, input.designId);
    }),

  // Edits made by hand in the editor: the design, the text of the copy it shows, or both, as one
  // undo step. The spec goes through the same checks as an agent's.
  editDesign: memberProcedure
    .input(
      postId.extend({
        designId: z.uuid(),
        spec: designSpecSchema.optional(),
        copy: z.object({ copyId: z.uuid(), value: copyInputSchema }).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      await requirePost(ctx.db, ctx.workspace.id, input.postId);
      const state = await editDesign(ctx.db, input.postId, input.designId, {
        spec: input.spec ? normalizeSpec(input.spec) : undefined,
        copy: input.copy
          ? { id: input.copy.copyId, value: input.copy.value }
          : undefined,
      });
      if (!state)
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "No such design or copy.",
        });
      return state;
    }),

  undoDesign: memberProcedure
    .input(postId.extend({ designId: z.uuid() }))
    .mutation(({ ctx, input }) => step(ctx, input, "undo")),

  redoDesign: memberProcedure
    .input(postId.extend({ designId: z.uuid() }))
    .mutation(({ ctx, input }) => step(ctx, input, "redo")),

  duplicateDesign: memberProcedure
    .input(postId.extend({ designId: z.uuid() }))
    .mutation(async ({ ctx, input }) => {
      await requirePost(ctx.db, ctx.workspace.id, input.postId);
      const id = await duplicateDesign(ctx.db, input.postId, input.designId);
      if (!id)
        throw new TRPCError({ code: "NOT_FOUND", message: "No such design." });
      return { id };
    }),

  deleteDesign: memberProcedure
    .input(postId.extend({ designId: z.uuid() }))
    .mutation(async ({ ctx, input }) => {
      await requirePost(ctx.db, ctx.workspace.id, input.postId);
      await deleteDesign(ctx.db, input.postId, input.designId);
    }),

  // A blank canvas or a copy of one of the brand's post types, for people who start by hand.
  startDesign: memberProcedure
    .input(postId.extend({ postTypeId: z.uuid().nullable() }))
    .mutation(async ({ ctx, input }) => {
      const detail = await requirePost(ctx.db, ctx.workspace.id, input.postId);
      const type = input.postTypeId
        ? await getPostType(ctx.db, ctx.workspace.id, input.postTypeId)
        : null;
      if (input.postTypeId && !type)
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "No such post type.",
        });
      const [id] = await addDesigns(ctx.db, input.postId, [
        type ? normalizeSpec(type.spec) : blankDesign(),
      ]);
      if (detail.copies.length === 0) {
        await addCopies(ctx.db, input.postId, [
          {
            headline: detail.post.title,
            body: "",
            cta: "Learn more",
            kicker: "",
            points: [],
          },
        ]);
      }
      return { id: id! };
    }),

  // A copy to fill in by hand, filled from the post title.
  addCopy: memberProcedure.input(postId).mutation(async ({ ctx, input }) => {
    const detail = await requirePost(ctx.db, ctx.workspace.id, input.postId);
    const [id] = await addCopies(ctx.db, input.postId, [
      {
        headline: detail.post.title.slice(0, 60),
        body: "",
        cta: "Learn more",
        kicker: "",
        points: [],
      },
    ]);
    return { id: id! };
  }),

  updateCopy: memberProcedure
    .input(postId.extend({ copyId: z.uuid(), copy: copyInputSchema }))
    .mutation(async ({ ctx, input }) => {
      const detail = await getPost(ctx.db, ctx.workspace.id, input.postId);
      if (
        !detail ||
        !(await updateCopy(ctx.db, input.postId, input.copyId, input.copy))
      ) {
        throw new TRPCError({ code: "NOT_FOUND", message: "No such copy." });
      }
    }),

  deleteCopy: memberProcedure
    .input(postId.extend({ copyId: z.uuid() }))
    .mutation(async ({ ctx, input }) => {
      const detail = await getPost(ctx.db, ctx.workspace.id, input.postId);
      if (!detail)
        throw new TRPCError({ code: "NOT_FOUND", message: "No such post." });
      await deleteCopy(ctx.db, input.postId, input.copyId);
    }),
});
