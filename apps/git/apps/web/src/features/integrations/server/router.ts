import { z } from "zod/v4";
import {
  connect,
  disconnect,
  listIntegrations,
  remoteRepos,
} from "~/features/integrations/server/service";
import { createTRPCRouter, failure, protectedProcedure } from "~/platform/trpc";

// Tokens never go back to the browser: every answer leaves them out.
export const integrationsRouter = createTRPCRouter({
  list: protectedProcedure.query(({ ctx }) => listIntegrations(ctx.viewer)),

  connect: protectedProcedure
    .input(
      z.object({
        provider: z.string(),
        baseUrl: z.string().default(""),
        token: z.string(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const res = await connect(ctx.viewer, input);
      if (!res.ok) throw failure(res);
      return res.integration;
    }),

  disconnect: protectedProcedure
    .input(z.object({ id: z.number().int() }))
    .mutation(async ({ ctx, input }) => {
      await disconnect(ctx.viewer, input.id);
      return { ok: true };
    }),

  repos: protectedProcedure
    .input(z.object({ id: z.number().int(), q: z.string().max(200) }))
    .query(async ({ ctx, input }) => {
      const res = await remoteRepos(ctx.viewer, input.id, input.q);
      if (!res.ok) throw failure(res);
      return res.repos;
    }),
});
