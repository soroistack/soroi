import { z } from "zod/v4";
import { pull } from "~/features/sync/server/pull";
import { push, pushInput } from "~/features/sync/server/push";
import { createTRPCRouter, personProcedure } from "~/platform/trpc";

// Offline copies of the person's groups sync here. The phone app is online only, so no app uses it now.
export const syncRouter = createTRPCRouter({
  pull: personProcedure
    .input(z.object({ cursor: z.string().max(80).nullish() }))
    .query(({ ctx, input }) => pull(ctx.db, ctx.actor, input.cursor)),

  push: personProcedure
    .input(pushInput)
    .mutation(({ ctx, input }) => push(ctx.db, ctx.actor, input)),
});
