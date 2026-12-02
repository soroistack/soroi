import { z } from "zod/v4";
import {
  branchNameSchema,
  mergeChoiceSchema,
  refNameSchema,
} from "~/features/branches/branches";
import {
  createBranch,
  deleteBranch,
  findBranch,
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

  // The branch's page: a merge plan, conflicts marked, and the branch's change sets.
  // By default the branch merges into its parent. `into` picks another target; `from` merges that ref into the branch.
  get: projectProcedure
    .input(
      z.object({
        branch: z.string().max(60),
        into: refNameSchema.optional(),
        from: refNameSchema.optional(),
      }),
    )
    .query(async ({ ctx, input }) => {
      const found = await findBranch(ctx.db, ctx.project.id, input.branch);
      if (!found)
        throw trpcError("NOT_FOUND", `Branch "${input.branch}" not found.`);
      const plan = input.from
        ? await planMerge(ctx.db, ctx.project.id, input.from, input.branch)
        : await planMerge(
            ctx.db,
            ctx.project.id,
            input.branch,
            input.into ?? found.parentName,
          );
      if (!plan.ok) throw trpcError("BAD_REQUEST", plan.message);
      const [summary] = (await listBranches(ctx.db, ctx.project.id)).filter(
        (row) => row.name === input.branch,
      );
      const changes = await listChangeSets(ctx.db, ctx.project.id, {
        limit: 50,
        branch: input.branch,
      });
      return {
        ...plan,
        parentName: found.parentName,
        mergedAt: found.mergedAt,
        summary: summary ?? null,
        changes,
      };
    }),

  create: projectProcedure
    .input(z.object({ name: branchNameSchema, from: refNameSchema.optional() }))
    .mutation(async ({ ctx, input }) => {
      const result = await createBranch(ctx.db, {
        projectId: ctx.project.id,
        name: input.name,
        userId: ctx.user.id,
        from: input.from,
      });
      if (!result.ok) throw trpcError("CONFLICT", result.message);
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
        source: refNameSchema,
        target: refNameSchema,
        message: z.string().max(500).optional(),
        choices: z.record(z.string(), mergeChoiceSchema).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const result = await mergeBranch(ctx.db, {
        projectId: ctx.project.id,
        source: input.source,
        target: input.target,
        actor: { userId: ctx.user.id, source: "web" },
        message: input.message,
        choices: input.choices,
      });
      if (!result.ok) throw trpcError("BAD_REQUEST", result.message);
      return result;
    }),
});
