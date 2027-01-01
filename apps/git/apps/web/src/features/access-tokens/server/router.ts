import { z } from "zod/v4";
import {
  createToken,
  deleteToken,
  listTokens,
} from "~/features/access-tokens/server/service";
import {
  createTRPCRouter,
  failure,
  protectedProcedure,
  recentSignInProcedure,
} from "~/platform/trpc";

export const accessTokensRouter = createTRPCRouter({
  list: protectedProcedure.query(({ ctx }) => listTokens(ctx.viewer.id)),

  // The plain token goes back once. Only its hash is stored.
  create: recentSignInProcedure
    .input(z.object({ name: z.string() }))
    .mutation(async ({ ctx, input }) => {
      const res = await createToken(ctx.viewer.id, input.name);
      if (!res.ok) throw failure({ status: 400, message: res.message });
      return { token: res.token };
    }),

  remove: protectedProcedure
    .input(z.object({ id: z.number().int() }))
    .mutation(async ({ ctx, input }) => {
      await deleteToken(ctx.viewer.id, input.id);
      return { ok: true };
    }),
});
