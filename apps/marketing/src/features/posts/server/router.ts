import { TRPCError } from "@trpc/server";
import { z } from "zod/v4";
import {
  generateFirstRound,
  iterateDesign,
  writeMoreCopies,
} from "~/features/ai/server/jobs";
import { copyInputSchema } from "~/features/copies/copy";
import { postFieldsSchema } from "~/features/posts/post-fields";
import {
  createPost,
  deleteCopy,
  deletePost,
  getPost,
  listPosts,
  pick,
  updateCopy,
  updatePost,
} from "~/features/posts/server/service";
import { createTRPCRouter, memberProcedure } from "~/platform/trpc";

const postId = z.object({ postId: z.uuid() });

const BUSY = "The AI still works on this post. Wait for it to finish.";

export const postsRouter = createTRPCRouter({
  list: memberProcedure.query(({ ctx }) => listPosts(ctx.db, ctx.workspace.id)),

  get: memberProcedure.input(postId).query(async ({ ctx, input }) => {
    const detail = await getPost(ctx.db, ctx.workspace.id, input.postId);
    if (!detail)
      throw new TRPCError({ code: "NOT_FOUND", message: "No such post." });
    return detail;
  }),

  // Creates the post and starts the first AI round at once.
  create: memberProcedure
    .input(postFieldsSchema)
    .mutation(async ({ ctx, input }) => {
      const row = await createPost(ctx.db, {
        ...input,
        workspaceId: ctx.workspace.id,
        userId: ctx.user.id,
      });
      const detail = await getPost(ctx.db, ctx.workspace.id, row.id);
      if (detail) void generateFirstRound(ctx.db, detail);
      return { id: row.id };
    }),

  update: memberProcedure
    .input(postId.extend(postFieldsSchema.shape))
    .mutation(async ({ ctx, input: { postId: id, ...fields } }) => {
      const row = await updatePost(ctx.db, ctx.workspace.id, id, fields);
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

  generate: memberProcedure.input(postId).mutation(async ({ ctx, input }) => {
    const detail = await getPost(ctx.db, ctx.workspace.id, input.postId);
    if (!detail)
      throw new TRPCError({ code: "NOT_FOUND", message: "No such post." });
    if (!(await generateFirstRound(ctx.db, detail)))
      throw new TRPCError({ code: "CONFLICT", message: BUSY });
  }),

  iterate: memberProcedure
    .input(
      postId.extend({
        designId: z.uuid(),
        instruction: z.string().trim().max(500),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const detail = await getPost(ctx.db, ctx.workspace.id, input.postId);
      if (!detail?.designs.some((item) => item.id === input.designId)) {
        throw new TRPCError({ code: "NOT_FOUND", message: "No such design." });
      }
      if (
        !(await iterateDesign(
          ctx.db,
          detail,
          input.designId,
          input.instruction,
        ))
      ) {
        throw new TRPCError({ code: "CONFLICT", message: BUSY });
      }
    }),

  writeCopies: memberProcedure
    .input(postId.extend({ instruction: z.string().trim().max(500) }))
    .mutation(async ({ ctx, input }) => {
      const detail = await getPost(ctx.db, ctx.workspace.id, input.postId);
      if (!detail)
        throw new TRPCError({ code: "NOT_FOUND", message: "No such post." });
      if (!(await writeMoreCopies(ctx.db, detail, input.instruction))) {
        throw new TRPCError({ code: "CONFLICT", message: BUSY });
      }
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
