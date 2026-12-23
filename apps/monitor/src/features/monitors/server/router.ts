import { z } from "zod/v4";
import { checkNow } from "~/features/checks/server/runner";
import { monitorInput } from "~/features/monitors/monitor-input";
import {
  createMonitor,
  deleteMonitor,
  getMonitor,
  listMonitors,
  requireMonitor,
  setPaused,
  updateMonitor,
} from "~/features/monitors/server/service";
import { createTRPCRouter, memberProcedure } from "~/platform/trpc";

const byId = z.object({ id: z.uuid() });

export const monitorsRouter = createTRPCRouter({
  list: memberProcedure.query(({ ctx }) =>
    listMonitors(ctx.statusDb, ctx.actor),
  ),
  get: memberProcedure
    .input(byId)
    .query(({ ctx, input }) => getMonitor(ctx.statusDb, ctx.actor, input.id)),
  create: memberProcedure
    .input(monitorInput)
    .mutation(async ({ ctx, input }) => {
      const row = await createMonitor(ctx.statusDb, ctx.actor, input);
      // The first check runs at once, so the new monitor has a state right away.
      await checkNow(ctx.statusDb, row);
      return { id: row.id };
    }),
  update: memberProcedure
    .input(byId.extend({ values: monitorInput }))
    .mutation(async ({ ctx, input }) => {
      await updateMonitor(ctx.statusDb, ctx.actor, input.id, input.values);
    }),
  setPaused: memberProcedure
    .input(byId.extend({ paused: z.boolean() }))
    .mutation(({ ctx, input }) =>
      setPaused(ctx.statusDb, ctx.actor, input.id, input.paused),
    ),
  checkNow: memberProcedure.input(byId).mutation(async ({ ctx, input }) => {
    const row = await requireMonitor(ctx.statusDb, ctx.actor, input.id);
    const after = await checkNow(ctx.statusDb, row);
    return {
      state: after?.state ?? row.state,
      error: after?.lastError ?? null,
    };
  }),
  remove: memberProcedure
    .input(byId)
    .mutation(({ ctx, input }) =>
      deleteMonitor(ctx.statusDb, ctx.actor, input.id),
    ),
});
