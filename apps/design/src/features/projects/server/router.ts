import {
  createProjectSchema,
  projectSettingsSchema,
} from "~/features/projects/projects";
import {
  createProject,
  listProjects,
  updateProjectSettings,
} from "~/features/projects/server/service";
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

  get: projectProcedure.query(({ ctx }) => {
    const { id, slug, name, designRules, version } = ctx.project;
    return { id, slug, name, designRules, version };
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

  updateSettings: projectProcedure
    .input(projectSettingsSchema)
    .mutation(({ ctx, input }) =>
      updateProjectSettings(ctx.db, ctx.project.id, input),
    ),
});
