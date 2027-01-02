import { z } from "zod/v4";
import { resumeSending, sendingHealth } from "~/features/limits/server/pause";
import {
  adminProcedure,
  createTRPCRouter,
  memberProcedure,
} from "~/platform/trpc";

export const healthRouter = createTRPCRouter({
  get: memberProcedure.query(({ ctx }) =>
    sendingHealth(ctx.db, ctx.actor.workspaceId),
  ),
  resume: adminProcedure
    .input(z.object({ domain: z.string().max(253) }))
    .mutation(({ ctx, input }) =>
      resumeSending(ctx.db, ctx.actor, input.domain),
    ),
});
