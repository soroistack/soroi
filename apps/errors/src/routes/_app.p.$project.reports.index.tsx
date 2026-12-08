import { createFileRoute } from "@tanstack/react-router";
import { ReportsPage } from "~/features/reports/components/ReportsPage";

export const Route = createFileRoute("/_app/p/$project/reports/")({
  loader: ({ context, params }) =>
    context.queryClient.ensureQueryData(
      context.trpc.reports.list.queryOptions({ project: params.project }),
    ),
  component: ReportsPage,
});
