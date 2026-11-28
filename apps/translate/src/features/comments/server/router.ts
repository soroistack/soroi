import { z } from "zod/v4";
import { commentBodySchema } from "~/features/comments/comments";
import { addComment, deleteComment } from "~/features/comments/server/service";
import { createTRPCRouter, projectProcedure, trpcError } from "~/platform/trpc";

export const commentsRouter = createTRPCRouter({
  add: projectProcedure
    .input(z.object({ key: z.string(), body: commentBodySchema }))
    .mutation(async ({ ctx, input }) => {
      const result = await addComment(ctx.db, {
        projectId: ctx.project.id,
        key: input.key,
        body: input.body,
        actor: { userId: ctx.user.id, source: "web" },
      });
      if (!result.ok)
        throw trpcError("NOT_FOUND", `Key "${input.key}" does not exist.`);
      return result;
    }),

  remove: projectProcedure
    .input(z.object({ id: z.uuid() }))
    .mutation(async ({ ctx, input }) => {
      const deleted = await deleteComment(ctx.db, {
        projectId: ctx.project.id,
        id: input.id,
        userId: ctx.user.id,
      });
      if (!deleted)
        throw trpcError("FORBIDDEN", "You can delete only your own comments.");
    }),
});
