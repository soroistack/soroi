import type { SpaceProcedure } from "~/platform/trpc";
import { z } from "zod/v4";
import { setReaction } from "~/features/emojis/server/reactions";
import { deleteEmoji, listEmojis } from "~/features/emojis/server/service";
import { createTRPCRouter } from "~/platform/trpc";

export const emojisRouter = (procedure: SpaceProcedure) =>
  createTRPCRouter({
    list: procedure.query(({ ctx }) =>
      listEmojis(ctx.db, ctx.actor.workspaceId),
    ),
    delete: procedure
      .input(z.object({ id: z.uuid() }))
      .mutation(async ({ ctx, input }) => {
        await deleteEmoji(ctx.db, ctx.actor, input.id);
        return { ok: true };
      }),
    react: procedure
      .input(
        z.object({
          messageId: z.uuid(),
          emoji: z.string().min(1).max(64),
          on: z.boolean(),
        }),
      )
      .mutation(({ ctx, input }) => setReaction(ctx.db, ctx.actor, input)),
  });
