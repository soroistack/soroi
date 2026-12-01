import type { DbOrTx } from "~/platform/db";
import { TRPCError } from "@trpc/server";
import { z } from "zod/v4";
import { copyInputSchema } from "~/features/copies/copy";
import { getLanguage } from "~/features/languages/server/service";
import { postFieldsSchema } from "~/features/posts/post-fields";
import {
  createPost,
  deleteCopy,
  deletePost,
  getPost,
  cancelRequest,
  listPosts,
  openRequest,
  pick,
  updateCopy,
  updatePost,
} from "~/features/posts/server/service";
import { createTRPCRouter, memberProcedure } from "~/platform/trpc";

const postId = z.object({ postId: z.uuid() });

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

  // Creates the post with an open request for the first round. The team's agent answers it over MCP.
  create: memberProcedure
    .input(postFieldsSchema)
    .mutation(async ({ ctx, input }) => {
      await checkLanguage(ctx.db, ctx.workspace.id, input.languageId);
      const row = await createPost(ctx.db, {
        ...input,
        workspaceId: ctx.workspace.id,
        userId: ctx.user.id,
      });
      await openRequest(ctx.db, row.id, {
        kind: "designs",
        instruction: "",
        designId: null,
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

  // Asks the team's AI agent for work. It answers over MCP; the app calls no model.
  request: memberProcedure
    .input(
      postId.extend({
        kind: z.enum(["designs", "variants", "copies"]),
        instruction: z.string().trim().max(500),
        designId: z.uuid().optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const detail = await getPost(ctx.db, ctx.workspace.id, input.postId);
      if (!detail)
        throw new TRPCError({ code: "NOT_FOUND", message: "No such post." });
      const designId = input.kind === "variants" ? input.designId : undefined;
      if (
        input.kind === "variants" &&
        !detail.designs.some((item) => item.id === designId)
      ) {
        throw new TRPCError({ code: "NOT_FOUND", message: "No such design." });
      }
      await openRequest(ctx.db, input.postId, {
        kind: input.kind,
        instruction: input.instruction,
        designId: designId ?? null,
      });
    }),

  cancelRequest: memberProcedure
    .input(postId)
    .mutation(async ({ ctx, input }) => {
      const detail = await getPost(ctx.db, ctx.workspace.id, input.postId);
      if (!detail)
        throw new TRPCError({ code: "NOT_FOUND", message: "No such post." });
      await cancelRequest(ctx.db, input.postId);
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
