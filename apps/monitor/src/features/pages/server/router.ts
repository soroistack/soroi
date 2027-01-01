import { z } from "zod/v4";
import { pageInput, pageMonitorsInput } from "~/features/pages/page-input";
import {
  createPage,
  deletePage,
  getPage,
  listPages,
  setPageMonitors,
  updatePage,
} from "~/features/pages/server/service";
import { createTRPCRouter, memberProcedure } from "~/platform/trpc";

const byId = z.object({ id: z.uuid() });

export const pagesRouter = createTRPCRouter({
  list: memberProcedure.query(({ ctx }) => listPages(ctx.statusDb, ctx.actor)),
  get: memberProcedure
    .input(byId)
    .query(({ ctx, input }) => getPage(ctx.statusDb, ctx.actor, input.id)),
  create: memberProcedure.input(pageInput).mutation(async ({ ctx, input }) => {
    const row = await createPage(ctx.statusDb, ctx.actor, input);
    return { id: row.id };
  }),
  update: memberProcedure
    .input(byId.extend({ values: pageInput }))
    .mutation(async ({ ctx, input }) => {
      await updatePage(ctx.statusDb, ctx.actor, input.id, input.values);
    }),
  setMonitors: memberProcedure
    .input(byId.extend({ items: pageMonitorsInput }))
    .mutation(({ ctx, input }) =>
      setPageMonitors(ctx.statusDb, ctx.actor, input.id, input.items),
    ),
  remove: memberProcedure
    .input(byId)
    .mutation(({ ctx, input }) =>
      deletePage(ctx.statusDb, ctx.actor, input.id),
    ),
});
