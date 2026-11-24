import type { Viewer } from "~/features/accounts/accounts";
import { z } from "zod/v4";
import { pingPayload } from "~/features/events/server/service";
import { findRepo } from "~/features/repos/server/service";
import {
  createHook,
  deleteHook,
  listHooks,
  ping,
} from "~/features/webhooks/server/service";
import {
  createTRPCRouter,
  failure,
  protectedProcedure,
  publicProcedure,
  trpcError,
} from "~/platform/trpc";

const repoInput = z.object({ ns: z.string(), name: z.string() });

// Repo admins only. Everyone else gets the same 404 as for a missing repo.
async function adminRepo(viewer: Viewer | null, ns: string, name: string) {
  const found = viewer ? await findRepo(viewer, ns, name) : null;
  if (found?.role !== "admin") throw trpcError("NOT_FOUND", "Not found");
  return found.repo;
}

export const webhooksRouter = createTRPCRouter({
  list: publicProcedure.input(repoInput).query(async ({ ctx, input }) => {
    const repo = await adminRepo(ctx.viewer, input.ns, input.name);
    return listHooks(repo.id);
  }),

  create: protectedProcedure
    .input(
      repoInput.extend({
        url: z.string(),
        secret: z.string(),
        events: z.array(z.string()),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const repo = await adminRepo(ctx.viewer, input.ns, input.name);
      const res = await createHook(repo.id, input);
      if (!res.ok) throw failure(res);
      return { id: res.id };
    }),

  remove: protectedProcedure
    .input(repoInput.extend({ id: z.number().int() }))
    .mutation(async ({ ctx, input }) => {
      const repo = await adminRepo(ctx.viewer, input.ns, input.name);
      await deleteHook(repo.id, input.id);
      return { ok: true };
    }),

  ping: protectedProcedure
    .input(repoInput.extend({ id: z.number().int() }))
    .mutation(async ({ ctx, input }) => {
      const repo = await adminRepo(ctx.viewer, input.ns, input.name);
      await ping(repo.id, input.id, pingPayload(repo, ctx.viewer));
      return { ok: true };
    }),
});
