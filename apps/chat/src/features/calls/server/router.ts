import type { SpaceProcedure } from "~/platform/trpc";
import { z } from "zod/v4";
import { MAX_CALL_TITLE, startCall } from "~/features/calls/server/service";
import { openCalls } from "~/features/calls/server/views";
import { createTRPCRouter } from "~/platform/trpc";

export const callsRouter = (procedure: SpaceProcedure) =>
  createTRPCRouter({
    open: procedure.query(({ ctx }) => openCalls(ctx.db, ctx.actor)),
    start: procedure
      .input(
        z.object({
          channelId: z.uuid(),
          title: z.string().max(MAX_CALL_TITLE).optional(),
        }),
      )
      .mutation(({ ctx, input }) => startCall(ctx.db, ctx.actor, input)),
  });
