import { z } from "zod/v4";
import { branchNameSchema } from "~/features/branches/branches";
import {
  createBranch,
  deleteBranch,
  listBranches,
  mergeBranch,
  planMerge,
} from "~/features/branches/server/service";
import { listChangeSets } from "~/features/translations/server/queries";
import { createTRPCRouter, projectProcedure, trpcError } from "~/platform/trpc";

export const branchesRouter = createTRPCRouter({
  list: projectProcedure.query(({ ctx }) =>
    listBranches(ctx.db, ctx.project.id),
  ),

  // The branch's page: every text it changed next to main's, conflicts marked, and its change sets.
  get: projectProcedure
    .input(z.object({ branch: z.string().max(60) }))
    .query(async ({ ctx, input }) => {
      const plan = await planMerge(ctx.db, ctx.project.id, input.branch);
      if (!plan)
        throw trpcError("NOT_FOUND", `Branch "${input.branch}" not found.`);
      const [summary] = (await listBranches(ctx.db, ctx.project.id)).filter(
        (row) => row.name === input.branch,
      );
      const changes = await listChangeSets(ctx.db, ctx.project.id, {
        limit: 50,
        branch: input.branch,
      });
      return { ...plan, summary: summary ?? null, changes };
    }),

  create: projectProcedure
    .input(z.object({ name: branchNameSchema }))
    .mutation(async ({ ctx, input }) => {
      const result = await createBranch(ctx.db, {
        projectId: ctx.project.id,
        name: input.name,
        userId: ctx.user.id,
      });
      if (!result.ok)
        throw trpcError("CONFLICT", `Branch "${input.name}" already exists.`);
      return result.branch;
    }),

  delete: projectProcedure
    .input(z.object({ branch: z.string().max(60) }))
    .mutation(async ({ ctx, input }) => {
      const deleted = await deleteBranch(ctx.db, ctx.project.id, input.branch);
      if (!deleted)
        throw trpcError("NOT_FOUND", `Branch "${input.branch}" not found.`);
      return { deleted };
    }),

  merge: projectProcedure
    .input(
      z.object({
        branch: z.string().max(60),
        message: z.string().max(500).optional(),
        choices: z.record(z.string(), z.enum(["branch", "main"])).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const result = await mergeBranch(ctx.db, {
        projectId: ctx.project.id,
        branch: input.branch,
        actor: { userId: ctx.user.id, source: "web" },
        message: input.message,
        choices: input.choices,
      });
      if (!result.ok) throw trpcError("BAD_REQUEST", result.message);
      return result;
    }),
});
