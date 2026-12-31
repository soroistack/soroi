import { createFileRoute } from "@tanstack/react-router";
import { ReportPage } from "~/features/reports/components/ReportPage";

export const Route = createFileRoute("/_app/p/$project/reports/$reportId")({
  loader: ({ context, params }) =>
    context.queryClient.ensureQueryData(
      context.trpc.reports.get.queryOptions({
        project: params.project,
        reportId: Number(params.reportId),
      }),
    ),
  head: () => ({ meta: [{ title: "Bug report · Soroi Monitor" }] }),
  component: ReportPage,
});
