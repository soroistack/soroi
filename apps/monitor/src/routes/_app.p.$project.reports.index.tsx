import { createFileRoute } from "@tanstack/react-router";
import { ReportsPage } from "~/features/reports/components/ReportsPage";

export const Route = createFileRoute("/_app/p/$project/reports/")({
  loader: ({ context, params }) =>
    Promise.all([
      context.queryClient.ensureQueryData(
        context.trpc.reports.list.queryOptions({ project: params.project }),
      ),
      context.queryClient.ensureQueryData(
        context.trpc.projects.get.queryOptions({ project: params.project }),
      ),
    ]),
  component: ReportsPage,
});
