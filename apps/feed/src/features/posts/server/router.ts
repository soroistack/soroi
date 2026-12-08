import { z } from "zod/v4";
import { REACTIONS } from "~/features/posts/server/schema";
import {
  addComment,
  createPost,
  deleteComment,
  deletePost,
  getPost,
  listFeed,
  MAX_COMMENT,
  MAX_TEXT,
  toggleReaction,
} from "~/features/posts/server/service";
import { createTRPCRouter, personProcedure } from "~/platform/trpc";

const postRef = z.object({ postId: z.uuid() });

export const postsRouter = createTRPCRouter({
  feed: personProcedure
    .input(
      z.object({
        groupId: z.uuid().nullish(),
        cursor: z.object({ createdAt: z.date(), id: z.uuid() }).nullish(),
      }),
    )
    .query(({ ctx, input }) => listFeed(ctx.db, ctx.actor, input)),

  get: personProcedure
    .input(postRef)
    .query(({ ctx, input }) => getPost(ctx.db, ctx.actor, input.postId)),

  create: personProcedure
    .input(
      z.object({
        groupIds: z.array(z.uuid()).min(1, "Pick at least one group.").max(50),
        text: z.string().max(MAX_TEXT).optional(),
        url: z.string().trim().max(2048).nullish(),
        mediaId: z.uuid().nullish(),
      }),
    )
    .mutation(({ ctx, input }) => createPost(ctx.db, ctx.actor, input)),

  delete: personProcedure
    .input(postRef)
    .mutation(({ ctx, input }) => deletePost(ctx.db, ctx.actor, input.postId)),

  react: personProcedure
    .input(postRef.extend({ emoji: z.enum(REACTIONS) }))
    .mutation(({ ctx, input }) =>
      toggleReaction(ctx.db, ctx.actor, input.postId, input.emoji),
    ),

  comment: personProcedure
    .input(postRef.extend({ text: z.string().max(MAX_COMMENT) }))
    .mutation(({ ctx, input }) =>
      addComment(ctx.db, ctx.actor, input.postId, input.text),
    ),

  deleteComment: personProcedure
    .input(z.object({ commentId: z.uuid() }))
    .mutation(({ ctx, input }) =>
      deleteComment(ctx.db, ctx.actor, input.commentId),
    ),
});
