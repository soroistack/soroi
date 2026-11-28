import { z } from "zod/v4";
import {
  createApiToken,
  listApiTokens,
  revokeApiToken,
} from "~/features/api-tokens/server/service";
import { createTRPCRouter, projectProcedure } from "~/platform/trpc";

export const apiTokensRouter = createTRPCRouter({
  list: projectProcedure.query(({ ctx }) =>
    listApiTokens(ctx.db, ctx.project.id),
  ),

  create: projectProcedure
    .input(
      z.object({
        name: z.string().trim().min(1, "Name the token.").max(80),
        canWrite: z.boolean(),
      }),
    )
    .mutation(({ ctx, input }) =>
      createApiToken(ctx.db, {
        projectId: ctx.project.id,
        name: input.name,
        canWrite: input.canWrite,
        userId: ctx.user.id,
      }),
    ),

  revoke: projectProcedure
    .input(z.object({ tokenId: z.uuid() }))
    .mutation(({ ctx, input }) =>
      revokeApiToken(ctx.db, ctx.project.id, input.tokenId),
    ),
});
