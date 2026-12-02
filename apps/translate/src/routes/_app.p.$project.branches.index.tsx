import { createFileRoute } from "@tanstack/react-router";
import { BranchesPage } from "~/features/branches/components/BranchesPage";

export const Route = createFileRoute("/_app/p/$project/branches/")({
  loader: ({ context, params }) =>
    context.queryClient.ensureQueryData(
      context.trpc.branches.list.queryOptions({ project: params.project }),
    ),
  component: BranchesPage,
});
