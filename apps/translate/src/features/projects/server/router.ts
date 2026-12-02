import { z } from "zod/v4";
import {
  createProjectSchema,
  localeInputSchema,
} from "~/features/projects/projects";
import {
  addLocale,
  createProject,
  listProjects,
  removeLocale,
  renameProject,
} from "~/features/projects/server/service";
import { getProjectStats } from "~/features/translations/server/queries";
import {
  createTRPCRouter,
  projectProcedure,
  protectedProcedure,
  trpcError,
} from "~/platform/trpc";

export const projectsRouter = createTRPCRouter({
  list: protectedProcedure.query(({ ctx }) =>
    listProjects(ctx.db, ctx.workspaceId),
  ),

  get: projectProcedure.query(async ({ ctx }) => {
    const stats = await getProjectStats(ctx.db, [ctx.project.id]);
    const { id, slug, name, sourceLocale, locales, changeCount } = ctx.project;
    return {
      id,
      slug,
      name,
      sourceLocale,
      locales,
      changeCount,
      stats: stats.get(id) ?? { keys: 0, branches: 0, stale: 0, filled: {} },
    };
  }),

  create: protectedProcedure
    .input(createProjectSchema)
    .mutation(async ({ ctx, input }) => {
      const result = await createProject(
        ctx.db,
        input,
        ctx.user.id,
        ctx.workspaceId,
      );
      if (!result.ok)
        throw trpcError("CONFLICT", `The address "${input.slug}" is taken.`);
      return { slug: result.project.slug };
    }),

  rename: projectProcedure
    .input(z.object({ name: z.string().trim().min(1).max(80) }))
    .mutation(({ ctx, input }) =>
      renameProject(ctx.db, ctx.project.id, input.name),
    ),

  addLocale: projectProcedure
    .input(z.object({ locale: localeInputSchema }))
    .mutation(async ({ ctx, input }) => {
      const result = await addLocale(ctx.db, ctx.project.id, input.locale);
      if (!result.ok)
        throw trpcError(
          "CONFLICT",
          `The project already has "${input.locale.code}".`,
        );
    }),

  removeLocale: projectProcedure
    .input(z.object({ code: z.string() }))
    .mutation(async ({ ctx, input }) => {
      const result = await removeLocale(ctx.db, ctx.project.id, input.code);
      if (!result.ok && result.reason === "source") {
        throw trpcError(
          "BAD_REQUEST",
          "The source language cannot be removed.",
        );
      }
    }),
});
