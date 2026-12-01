import { z } from "zod/v4";
import {
  createApiToken,
  listApiTokens,
  revokeApiToken,
} from "~/features/api-tokens/server/service";
import { createTRPCRouter, memberProcedure } from "~/platform/trpc";

export const apiTokensRouter = createTRPCRouter({
  list: memberProcedure.query(({ ctx }) =>
    listApiTokens(ctx.db, ctx.user.id, ctx.workspace.id),
  ),

  create: memberProcedure
    .input(
      z.object({ name: z.string().trim().min(1, "Name the token.").max(80) }),
    )
    .mutation(({ ctx, input }) =>
      createApiToken(ctx.db, {
        userId: ctx.user.id,
        workspaceId: ctx.workspace.id,
        name: input.name,
      }),
    ),

  revoke: memberProcedure
    .input(z.object({ tokenId: z.uuid() }))
    .mutation(({ ctx, input }) =>
      revokeApiToken(ctx.db, ctx.user.id, input.tokenId),
    ),
});
