import { z } from "zod/v4";
import { publicIncident, publicPage } from "~/features/public/server/service";
import { createTRPCRouter, publicProcedure } from "~/platform/trpc";

const slug = z.string().min(1).max(60);

// Anyone may read a published page. A signed-in member also sees an unpublished one.

export const publicRouter = createTRPCRouter({
  page: publicProcedure
    .input(z.object({ slug }))
    .query(({ ctx, input }) =>
      publicPage(ctx.statusDb, input.slug, ctx.viewer?.id ?? null),
    ),
  incident: publicProcedure
    .input(z.object({ slug, id: z.uuid() }))
    .query(({ ctx, input }) =>
      publicIncident(
        ctx.statusDb,
        input.slug,
        input.id,
        ctx.viewer?.id ?? null,
      ),
    ),
});
