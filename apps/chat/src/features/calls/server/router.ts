import { z } from "zod/v4";
import { MAX_CALL_TITLE, startCall } from "~/features/calls/server/service";
import { openCalls } from "~/features/calls/server/views";
import { createTRPCRouter, memberProcedure } from "~/platform/trpc";

export const callsRouter = createTRPCRouter({
  open: memberProcedure.query(({ ctx }) => openCalls(ctx.db, ctx.actor)),
  start: memberProcedure
    .input(
      z.object({
        channelId: z.uuid(),
        title: z.string().max(MAX_CALL_TITLE).optional(),
      }),
    )
    .mutation(({ ctx, input }) => startCall(ctx.db, ctx.actor, input)),
});
