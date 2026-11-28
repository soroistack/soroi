import { z } from "zod/v4";
import { normalizeOrigin } from "~/features/overlay/overlay";
import { createOverlayGrant } from "~/features/overlay/server/service";
import { createTRPCRouter, projectProcedure, trpcError } from "~/platform/trpc";

export const overlayRouter = createTRPCRouter({
  // Only a person clicking Allow on the connect page makes a grant. The page shows the origin first.
  grant: projectProcedure
    .input(z.object({ origin: z.string() }))
    .mutation(async ({ ctx, input }) => {
      const origin = normalizeOrigin(input.origin);
      if (!origin)
        throw trpcError("BAD_REQUEST", "This page address is not valid.");
      const grant = await createOverlayGrant(ctx.db, {
        projectId: ctx.project.id,
        userId: ctx.user.id,
        origin,
      });
      return {
        token: grant.token,
        expiresAt: grant.expiresAt,
        userName: ctx.user.name,
      };
    }),
});
