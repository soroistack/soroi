import { z } from "zod/v4";
import { readApiFile } from "~/features/openapi/read-api-file";
import {
  createProject,
  deleteProject,
  listProjects,
  projectEndpoint,
  projectFlow,
  projectOutline,
} from "~/features/projects/server/service";
import { createTRPCRouter, memberProcedure } from "~/platform/trpc";

const id = z.uuid();

export const projectsRouter = createTRPCRouter({
  list: memberProcedure.query(({ ctx }) => listProjects(ctx.db, ctx.actor)),
  outline: memberProcedure
    .input(z.object({ id }))
    .query(({ ctx, input }) => projectOutline(ctx.db, ctx.actor, input.id)),
  endpoint: memberProcedure
    .input(z.object({ id, slug: z.string().max(600) }))
    .query(({ ctx, input }) =>
      projectEndpoint(ctx.db, ctx.actor, input.id, input.slug),
    ),
  flow: memberProcedure
    .input(z.object({ id, flowId: z.string().max(100) }))
    .query(({ ctx, input }) =>
      projectFlow(ctx.db, ctx.actor, input.id, input.flowId),
    ),
  createFromFile: memberProcedure
    .input(z.object({ text: z.string().max(5_000_000) }))
    .mutation(async ({ ctx, input }) => {
      const row = await createProject(
        ctx.db,
        ctx.actor,
        readApiFile(input.text),
        "file",
      );
      return { id: row.id };
    }),
  delete: memberProcedure
    .input(z.object({ id }))
    .mutation(({ ctx, input }) => deleteProject(ctx.db, ctx.actor, input.id)),
});
