import { z } from "zod/v4";
import { linkRepo } from "~/features/linked/server/link";
import {
  importRepo,
  stopMirroring,
  syncMirror,
} from "~/features/mirrors/server/service";
import { roleAtLeast } from "~/features/repos/repos";
import { findRepo } from "~/features/repos/server/service";
import {
  createTRPCRouter,
  failure,
  protectedProcedure,
  trpcError,
} from "~/platform/trpc";

const repoInput = z.object({ ns: z.string(), name: z.string() });

export const mirrorsRouter = createTRPCRouter({
  import: protectedProcedure
    .input(
      z.object({
        url: z.string(),
        token: z.string().default(""),
        integrationId: z.number().int().default(0),
        mirror: z.boolean().default(false),
        // Link instead of copying: the code stays on GitHub or GitLab.
        link: z.boolean().default(false),
        namespace: z.string().optional(),
        name: z.string().default(""),
        description: z.string().default(""),
        isPrivate: z.boolean().default(true),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const res = input.link
        ? await linkRepo(ctx.viewer, input)
        : await importRepo(ctx.viewer, input);
      if (!res.ok) throw failure(res);
      return { url: `/${res.repo.namespace}/${res.repo.name}` };
    }),

  sync: protectedProcedure.input(repoInput).mutation(async ({ ctx, input }) => {
    const found = await findRepo(ctx.viewer, input.ns, input.name);
    if (!found) throw trpcError("NOT_FOUND", "Not found");
    if (!roleAtLeast(found.role, "write"))
      throw trpcError("FORBIDDEN", "You do not have access");
    const res = await syncMirror(found.repo);
    if (!res.ok) throw failure(res);
    return { changed: res.changed };
  }),

  stop: protectedProcedure.input(repoInput).mutation(async ({ ctx, input }) => {
    const found = await findRepo(ctx.viewer, input.ns, input.name);
    if (!found) throw trpcError("NOT_FOUND", "Not found");
    const res = await stopMirroring(found.repo, found.role);
    if (!res.ok) throw failure(res);
    return { ok: true };
  }),
});
