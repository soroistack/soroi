import {
  importIssuesInput,
  knownIssuesInput,
} from "~/features/import/imported-issue";
import { importIssues, knownIssues } from "~/features/import/server/service";
import { createTRPCRouter, manageProcedure } from "~/platform/trpc";

// An import can add teams and statuses, so it needs an owner or admin.
export const importRouter = createTRPCRouter({
  // A mutation only because thousands of ids do not fit in the URL of a query.
  known: manageProcedure
    .input(knownIssuesInput)
    .mutation(({ ctx, input }) => knownIssues(ctx.workspace.id, input)),

  run: manageProcedure
    .input(importIssuesInput)
    .mutation(({ ctx, input }) =>
      importIssues(ctx.workspace.id, ctx.viewer.id, input),
    ),
});
