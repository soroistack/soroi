import { z } from "zod/v4";
import {
  addKey,
  deleteKey,
  listKeys,
} from "~/features/ssh-keys/server/service";
import {
  createTRPCRouter,
  failure,
  protectedProcedure,
  recentSignInProcedure,
} from "~/platform/trpc";

export const sshKeysRouter = createTRPCRouter({
  list: protectedProcedure.query(({ ctx }) => listKeys(ctx.viewer.id)),

  add: recentSignInProcedure
    .input(z.object({ name: z.string(), publicKey: z.string() }))
    .mutation(async ({ ctx, input }) => {
      const res = await addKey(ctx.viewer.id, input.name, input.publicKey);
      if (!res.ok) throw failure(res);
      return res.key;
    }),

  remove: protectedProcedure
    .input(z.object({ id: z.number().int() }))
    .mutation(async ({ ctx, input }) => {
      await deleteKey(ctx.viewer.id, input.id);
      return { ok: true };
    }),
});
