import { z } from "zod/v4";
import {
  createToken,
  deleteToken,
  listTokens,
} from "~/features/access-tokens/server/service";
import { env } from "~/platform/env";
import {
  createTRPCRouter,
  notFound,
  protectedProcedure,
} from "~/platform/trpc";

export const accessTokensRouter = createTRPCRouter({
  list: protectedProcedure.query(async ({ ctx }) => ({
    tokens: await listTokens(ctx.viewer.id, ctx.ownerId),
    mcpUrl: `${env.GLANCE_URL}/mcp`,
  })),

  create: protectedProcedure
    .input(
      z.object({
        name: z.string().trim().min(1, "Give the token a name").max(60),
      }),
    )
    .mutation(async ({ ctx, input }) => ({
      token: await createToken(ctx.viewer.id, ctx.ownerId, input.name),
    })),

  delete: protectedProcedure
    .input(z.object({ id: z.uuid() }))
    .mutation(async ({ ctx, input }) => {
      if (!(await deleteToken(ctx.viewer.id, input.id))) throw notFound();
      return { ok: true };
    }),
});
