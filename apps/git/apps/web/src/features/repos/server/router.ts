import type { Repo } from "~/features/repos/server/service";
import { z } from "zod/v4";
import { createRepoInput } from "~/features/repos/repos";
import {
  createRepo,
  creatableNamespaces,
  deleteRepo,
  findRepo,
  listCollaborators,
  listForViewer,
  listPublic,
  removeCollaborator,
  setCollaborator,
  updateRepo,
} from "~/features/repos/server/service";
import {
  createTRPCRouter,
  failure,
  protectedProcedure,
  publicProcedure,
  trpcError,
} from "~/platform/trpc";

const repoInput = z.object({ ns: z.string(), name: z.string() });

// What a repo list shows. Dates go out as unix seconds, like the git data.
export function summary(repo: Repo) {
  return {
    id: repo.id,
    namespace: repo.namespace,
    name: repo.name,
    description: repo.description,
    isPrivate: repo.isPrivate,
    isMirror: repo.mirrorUrl !== "",
    createdAt: Math.floor(repo.createdAt.getTime() / 1000),
    pushedAt: repo.pushedAt ? Math.floor(repo.pushedAt.getTime() / 1000) : null,
  };
}

export type RepoSummary = ReturnType<typeof summary>;

export const reposRouter = createTRPCRouter({
  mine: protectedProcedure.query(async ({ ctx }) =>
    (await listForViewer(ctx.viewer)).map(summary),
  ),

  public: publicProcedure.query(async () => (await listPublic()).map(summary)),

  // Repo names for the ⌘K palette: the viewer's own and shared ones, or public ones when logged out.
  paletteNames: publicProcedure.query(async ({ ctx }) =>
    (ctx.viewer ? await listForViewer(ctx.viewer) : await listPublic()).map(
      (r) => `${r.namespace}/${r.name}`,
    ),
  ),

  namespaces: protectedProcedure.query(({ ctx }) =>
    creatableNamespaces(ctx.viewer),
  ),

  create: protectedProcedure
    .input(createRepoInput)
    .mutation(async ({ ctx, input }) => {
      const res = await createRepo(ctx.viewer, input);
      if (!res.ok) throw failure(res);
      return { url: `/${res.repo.namespace}/${res.repo.name}` };
    }),

  // Repo settings. Admins only; everyone else gets the same 404 as for a missing repo.
  settings: publicProcedure.input(repoInput).query(async ({ ctx, input }) => {
    const found = ctx.viewer
      ? await findRepo(ctx.viewer, input.ns, input.name)
      : null;
    if (found?.role !== "admin") throw trpcError("NOT_FOUND", "Not found");
    return { collaborators: await listCollaborators(found.repo.id) };
  }),

  update: protectedProcedure
    .input(
      repoInput.extend({
        newName: z.string().optional(),
        description: z.string().optional(),
        isPrivate: z.boolean().optional(),
        defaultBranch: z.string().optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const found = await findRepo(ctx.viewer, input.ns, input.name);
      if (!found) throw trpcError("NOT_FOUND", "Not found");
      const res = await updateRepo(found.repo, found.role, {
        name: input.newName,
        description: input.description,
        isPrivate: input.isPrivate,
        defaultBranch: input.defaultBranch,
      });
      if (!res.ok) throw failure(res);
      return { url: `/${found.repo.namespace}/${res.name}` };
    }),

  remove: protectedProcedure
    .input(repoInput)
    .mutation(async ({ ctx, input }) => {
      const found = await findRepo(ctx.viewer, input.ns, input.name);
      if (!found) throw trpcError("NOT_FOUND", "Not found");
      const res = await deleteRepo(found.repo, found.role);
      if (!res.ok) throw failure(res);
      return { ok: true };
    }),

  setCollaborator: protectedProcedure
    .input(repoInput.extend({ username: z.string(), role: z.string() }))
    .mutation(async ({ ctx, input }) => {
      const found = await findRepo(ctx.viewer, input.ns, input.name);
      if (!found) throw trpcError("NOT_FOUND", "Not found");
      const res = await setCollaborator(
        found.repo,
        found.role,
        input.username,
        input.role,
      );
      if (!res.ok) throw failure(res);
      return { ok: true };
    }),

  removeCollaborator: protectedProcedure
    .input(repoInput.extend({ userId: z.string() }))
    .mutation(async ({ ctx, input }) => {
      const found = await findRepo(ctx.viewer, input.ns, input.name);
      if (!found) throw trpcError("NOT_FOUND", "Not found");
      const res = await removeCollaborator(
        found.repo,
        found.role,
        input.userId,
      );
      if (!res.ok) throw failure(res);
      return { ok: true };
    }),
});
