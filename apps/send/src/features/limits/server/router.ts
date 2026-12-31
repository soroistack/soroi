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
  resume: adminProcedure.mutation(({ ctx }) =>
    resumeSending(ctx.db, ctx.actor),
  ),
});
