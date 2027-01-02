import { z } from "zod/v4";
import {
  publicEndpointPage,
  publicFlowPage,
  publicSite,
} from "~/features/publishing/server/service";
import { auth } from "~/platform/auth";
import { createTRPCRouter, publicProcedure } from "~/platform/trpc";

const slug = z.string().max(100);
const viewer = async () => (await auth.user())?.id ?? null;

// Anyone reads a published page. Before that, members of its workspace see the same data as a preview.
export const publicRouter = createTRPCRouter({
  site: publicProcedure
    .input(z.object({ slug }))
    .query(({ ctx, input }) => publicSite(ctx.db, input.slug, viewer)),
  endpoint: publicProcedure
    .input(z.object({ slug, endpoint: z.string().max(600) }))
    .query(({ ctx, input }) =>
      publicEndpointPage(ctx.db, input.slug, input.endpoint, viewer),
    ),
  flow: publicProcedure
    .input(z.object({ slug, flowId: z.string().max(100) }))
    .query(({ ctx, input }) =>
      publicFlowPage(ctx.db, input.slug, input.flowId, viewer),
    ),
});
