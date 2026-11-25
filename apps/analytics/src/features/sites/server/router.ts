import { z } from "zod/v4";
import {
  createSite,
  deleteSite,
  getOwnedSite,
  listSites,
  updateSite,
} from "~/features/sites/server/service";
import { siteInput } from "~/features/sites/sites";
import { env } from "~/platform/env";
import {
  badRequest,
  createTRPCRouter,
  notFound,
  protectedProcedure,
} from "~/platform/trpc";

const siteId = z.object({ siteId: z.uuid() });

export const sitesRouter = createTRPCRouter({
  list: protectedProcedure.query(({ ctx }) => listSites(ctx.viewer.id)),

  get: protectedProcedure.input(siteId).query(async ({ ctx, input }) => {
    const row = await getOwnedSite(ctx.viewer.id, input.siteId);
    if (!row) throw notFound("No such app");
    return { ...row, baseUrl: env.GLANCE_URL };
  }),

  create: protectedProcedure
    .input(siteInput)
    .mutation(async ({ ctx, input }) => {
      const res = await createSite(ctx.viewer.id, input);
      if (!res.ok) throw badRequest(res.message);
      return res.site;
    }),

  update: protectedProcedure
    .input(siteInput.extend(siteId.shape))
    .mutation(async ({ ctx, input: { siteId: id, ...rest } }) => {
      const res = await updateSite(ctx.viewer.id, id, rest);
      if (!res.ok) throw badRequest(res.message);
      return res.site;
    }),

  delete: protectedProcedure.input(siteId).mutation(async ({ ctx, input }) => {
    if (!(await deleteSite(ctx.viewer.id, input.siteId))) throw notFound();
    return { ok: true };
  }),
});
