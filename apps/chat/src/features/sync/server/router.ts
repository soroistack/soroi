import { z } from "zod/v4";
import { pull } from "~/features/sync/server/pull";
import { createTRPCRouter, memberProcedure } from "~/platform/trpc";

// For apps that keep a copy of the chat (desktop, phone). Writes go through messages.send with an id
// the app makes, so a retried send is stored once.
export const syncRouter = createTRPCRouter({
  pull: memberProcedure
    .input(z.object({ cursor: z.string().max(200).nullish() }))
    .query(({ ctx, input }) => pull(ctx.db, ctx.actor, input.cursor)),
});
