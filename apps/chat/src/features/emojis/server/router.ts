import { z } from "zod/v4";
import { setReaction } from "~/features/emojis/server/reactions";
import { deleteEmoji, listEmojis } from "~/features/emojis/server/service";
import { createTRPCRouter, memberProcedure } from "~/platform/trpc";

export const emojisRouter = createTRPCRouter({
  list: memberProcedure.query(({ ctx }) =>
    listEmojis(ctx.db, ctx.actor.workspaceId),
  ),
  delete: memberProcedure
    .input(z.object({ id: z.uuid() }))
    .mutation(async ({ ctx, input }) => {
      await deleteEmoji(ctx.db, ctx.actor, input.id);
      return { ok: true };
    }),
  react: memberProcedure
    .input(
      z.object({
        messageId: z.uuid(),
        emoji: z.string().min(1).max(64),
        on: z.boolean(),
      }),
    )
    .mutation(({ ctx, input }) => setReaction(ctx.db, ctx.actor, input)),
});
