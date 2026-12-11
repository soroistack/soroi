import { z } from "zod/v4";
import { publicIncident, publicPage } from "~/features/public/server/service";
import { auth } from "~/platform/auth";
import { createTRPCRouter, publicProcedure } from "~/platform/trpc";

const slug = z.string().min(1).max(60);

// Anyone may read a published page. A signed-in member also sees an unpublished one.
async function viewerId() {
  const user = await auth.user().catch(() => null);
  return user?.id ?? null;
}

export const publicRouter = createTRPCRouter({
  page: publicProcedure
    .input(z.object({ slug }))
    .query(async ({ ctx, input }) =>
      publicPage(ctx.db, input.slug, await viewerId()),
    ),
  incident: publicProcedure
    .input(z.object({ slug, id: z.uuid() }))
    .query(async ({ ctx, input }) =>
      publicIncident(ctx.db, input.slug, input.id, await viewerId()),
    ),
});
