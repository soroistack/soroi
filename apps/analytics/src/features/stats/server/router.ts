import { z } from "zod/v4";
import { getOwnedSite } from "~/features/sites/server/service";
import { overview, siteStats } from "~/features/stats/server/service";
import { rangeSchema } from "~/features/stats/stats";
import {
  createTRPCRouter,
  notFound,
  protectedProcedure,
} from "~/platform/trpc";

export const statsRouter = createTRPCRouter({
  overview: protectedProcedure.query(({ ctx }) => overview(ctx.viewer.id)),

  site: protectedProcedure
    .input(z.object({ siteId: z.uuid(), range: rangeSchema }))
    .query(async ({ ctx, input }) => {
      const site = await getOwnedSite(ctx.viewer.id, input.siteId);
      if (!site) throw notFound("No such app");
      return { site, stats: await siteStats(site, input.range) };
    }),
});
