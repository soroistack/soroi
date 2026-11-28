import { z } from "zod/v4";
import {
  createApiToken,
  listApiTokens,
  revokeApiToken,
} from "~/features/api-tokens/server/service";
import { createTRPCRouter, protectedProcedure } from "~/platform/trpc";

export const apiTokensRouter = createTRPCRouter({
  list: protectedProcedure.query(({ ctx }) =>
    listApiTokens(ctx.db, ctx.user.id, ctx.workspaceId),
  ),

  create: protectedProcedure
    .input(
      z.object({
        name: z.string().trim().min(1, "Name the token.").max(80),
        canWrite: z.boolean(),
      }),
    )
    .mutation(({ ctx, input }) =>
      createApiToken(ctx.db, {
        userId: ctx.user.id,
        workspaceId: ctx.workspaceId,
        name: input.name,
        canWrite: input.canWrite,
      }),
    ),

  revoke: protectedProcedure
    .input(z.object({ tokenId: z.uuid() }))
    .mutation(({ ctx, input }) =>
      revokeApiToken(ctx.db, ctx.user.id, input.tokenId),
    ),
});
