import { z } from "zod/v4";
import { setTheme } from "~/features/accounts/server/service";
import { createTRPCRouter, protectedProcedure } from "~/platform/trpc";

export const accountsRouter = createTRPCRouter({
  setTheme: protectedProcedure
    .input(z.object({ theme: z.enum(["system", "light", "dark"]) }))
    .mutation(async ({ ctx, input }) => {
      await setTheme(ctx.viewer.id, input.theme);
      return { ok: true };
    }),
});
