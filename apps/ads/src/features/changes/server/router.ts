import { z } from "zod/v4";
import {
  approve,
  listChanges,
  reject,
  waitingChanges,
} from "~/features/changes/server/service";
import { createTRPCRouter, memberProcedure } from "~/platform/trpc";

export const changesRouter = createTRPCRouter({
  list: memberProcedure.query(({ ctx }) =>
    listChanges(ctx.db, ctx.workspace.id),
  ),

  waiting: memberProcedure.query(({ ctx }) =>
    waitingChanges(ctx.db, ctx.workspace.id),
  ),

  approve: memberProcedure
    .input(z.object({ changeId: z.uuid() }))
    .mutation(({ ctx, input }) => approve(ctx.db, ctx.actor, input.changeId)),

  reject: memberProcedure
    .input(z.object({ changeId: z.uuid() }))
    .mutation(({ ctx, input }) => reject(ctx.db, ctx.actor, input.changeId)),
});
