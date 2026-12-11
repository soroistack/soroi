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
  list: memberProcedure.query(({ ctx }) => listPages(ctx.db, ctx.actor)),
  get: memberProcedure
    .input(byId)
    .query(({ ctx, input }) => getPage(ctx.db, ctx.actor, input.id)),
  create: memberProcedure.input(pageInput).mutation(async ({ ctx, input }) => {
    const row = await createPage(ctx.db, ctx.actor, input);
    return { id: row.id };
  }),
  update: memberProcedure
    .input(byId.extend({ values: pageInput }))
    .mutation(async ({ ctx, input }) => {
      await updatePage(ctx.db, ctx.actor, input.id, input.values);
    }),
  setMonitors: memberProcedure
    .input(byId.extend({ items: pageMonitorsInput }))
    .mutation(({ ctx, input }) =>
      setPageMonitors(ctx.db, ctx.actor, input.id, input.items),
    ),
  remove: memberProcedure
    .input(byId)
    .mutation(({ ctx, input }) => deletePage(ctx.db, ctx.actor, input.id)),
});
