import { z } from "zod/v4";
import {
  listMembers,
  removeMember,
  setMember,
} from "~/features/linked/server/members";
import { syncLinked } from "~/features/linked/server/sync";
import { roleAtLeast } from "~/features/repos/repos";
import { findRepo } from "~/features/repos/server/service";
import {
  createTRPCRouter,
  failure,
  protectedProcedure,
  trpcError,
} from "~/platform/trpc";

const repoInput = z.object({ ns: z.string(), name: z.string() });

async function found(
  viewer: Parameters<typeof findRepo>[0],
  input: z.infer<typeof repoInput>,
) {
  const res = await findRepo(viewer, input.ns, input.name);
  if (!res?.repo.linkProvider) throw trpcError("NOT_FOUND", "Not found");
  return res;
}

export const linkedRouter = createTRPCRouter({
  // Fetches from the original now.
  sync: protectedProcedure.input(repoInput).mutation(async ({ ctx, input }) => {
    const { repo, role } = await found(ctx.viewer, input);
    if (!roleAtLeast(role, "write"))
      throw trpcError("FORBIDDEN", "You do not have access");
    const res = await syncLinked(repo, { actor: ctx.viewer });
    if (!res.ok) throw failure(res);
    return { changed: res.changed };
  }),

  members: protectedProcedure.input(repoInput).query(async ({ ctx, input }) => {
    const { repo, role } = await found(ctx.viewer, input);
    const res = await listMembers(repo, role, ctx.viewer);
    if (!res.ok) throw failure(res);
    return { members: res.members, actingAs: res.actingAs };
  }),

  setMember: protectedProcedure
    .input(
      repoInput.extend({
        username: z.string().default(""),
        id: z.string().default(""),
        invitationId: z.number().int().default(0),
        role: z.string(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const { repo, role } = await found(ctx.viewer, input);
      const res = await setMember(repo, role, ctx.viewer, input);
      if (!res.ok) throw failure(res);
      return { ok: true };
    }),

  removeMember: protectedProcedure
    .input(
      repoInput.extend({
        id: z.string(),
        invitationId: z.number().int().default(0),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const { repo, role } = await found(ctx.viewer, input);
      const res = await removeMember(repo, role, ctx.viewer, input);
      if (!res.ok) throw failure(res);
      return { ok: true };
    }),
});
