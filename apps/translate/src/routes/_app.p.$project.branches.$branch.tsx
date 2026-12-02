import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";
import { BranchPage } from "~/features/branches/components/BranchPage";

export const Route = createFileRoute("/_app/p/$project/branches/$branch")({
  // `into`: merge this branch into another one than its parent. `from`: merge that one into this branch.
  validateSearch: z.object({
    into: z.string().max(60).optional(),
    from: z.string().max(60).optional(),
  }),
  loaderDeps: ({ search }) => ({ into: search.into, from: search.from }),
  loader: ({ context, params, deps }) =>
    Promise.all([
      context.queryClient.ensureQueryData(
        context.trpc.branches.get.queryOptions({
          project: params.project,
          branch: params.branch,
          into: deps.into,
          from: deps.from,
        }),
      ),
      context.queryClient.ensureQueryData(
        context.trpc.branches.list.queryOptions({ project: params.project }),
      ),
    ]),
  component: BranchPage,
});
