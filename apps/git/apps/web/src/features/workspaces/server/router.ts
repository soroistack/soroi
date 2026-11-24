import { z } from "zod/v4";
import { summary } from "~/features/repos/server/router";
import {
  createWorkspace,
  deleteWorkspace,
  listWorkspaces,
  removeMember,
  renameWorkspace,
  setMember,
  workspacePage,
} from "~/features/workspaces/server/service";
import {
  createTRPCRouter,
  failure,
  protectedProcedure,
  publicProcedure,
  trpcError,
} from "~/platform/trpc";

const slugInput = z.object({ slug: z.string() });

export const workspacesRouter = createTRPCRouter({
  mine: protectedProcedure.query(({ ctx }) => listWorkspaces(ctx.viewer)),

  page: publicProcedure
    .input(slugInput.extend({ tab: z.string().default("") }))
    .query(async ({ ctx, input }) => {
      const page = await workspacePage(ctx.viewer, input.slug, input.tab);
      if (!page) throw trpcError("NOT_FOUND", "Not found");
      return { ...page, repos: page.repos.map(summary) };
    }),

  create: protectedProcedure
    .input(z.object({ slug: z.string(), name: z.string() }))
    .mutation(async ({ ctx, input }) => {
      const res = await createWorkspace(ctx.viewer, input);
      if (!res.ok) throw failure(res);
      return res.workspace;
    }),

  setMember: protectedProcedure
    .input(slugInput.extend({ username: z.string(), role: z.string() }))
    .mutation(async ({ ctx, input }) => {
      const res = await setMember(
        ctx.viewer,
        input.slug,
        input.username,
        input.role,
      );
      if (!res.ok) throw failure(res);
      return { ok: true };
    }),

  removeMember: protectedProcedure
    .input(slugInput.extend({ userId: z.string() }))
    .mutation(async ({ ctx, input }) => {
      const res = await removeMember(ctx.viewer, input.slug, input.userId);
      if (!res.ok) throw failure(res);
      return { ok: true };
    }),

  rename: protectedProcedure
    .input(slugInput.extend({ name: z.string() }))
    .mutation(async ({ ctx, input }) => {
      const res = await renameWorkspace(ctx.viewer, input.slug, input.name);
      if (!res.ok) throw failure(res);
      return { ok: true };
    }),

  remove: protectedProcedure
    .input(slugInput)
    .mutation(async ({ ctx, input }) => {
      const res = await deleteWorkspace(ctx.viewer, input.slug);
      if (!res.ok) throw failure(res);
      return { ok: true };
    }),
});
