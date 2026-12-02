import { createFileRoute } from "@tanstack/react-router";
import { BranchPage } from "~/features/branches/components/BranchPage";

export const Route = createFileRoute("/_app/p/$project/branches/$branch")({
  loader: ({ context, params }) =>
    context.queryClient.ensureQueryData(
      context.trpc.branches.get.queryOptions({
        project: params.project,
        branch: params.branch,
      }),
    ),
  component: BranchPage,
});
