import { z } from "zod/v4";
import { listActivity } from "~/features/activity/server/service";
import { createTRPCRouter, memberProcedure } from "~/platform/trpc";

export const activityRouter = createTRPCRouter({
  // Pages of 50, newest first. `cursor` comes from the page before.
  list: memberProcedure
    .input(
      z.object({
        groupId: z.uuid().optional(),
        cursor: z.string().max(100).nullish(),
      }),
    )
    .query(({ ctx, input }) => listActivity(ctx.db, ctx.actor, input)),
});
