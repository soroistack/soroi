import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";
import { requireViewer } from "~/features/accounts/session";
import { OverviewPage } from "~/features/stats/components/OverviewPage";
import { chartModeSchema, sortSchema } from "~/features/stats/stats";

export const Route = createFileRoute("/")({
  validateSearch: z.object({
    sort: sortSchema.optional(),
    tag: z.string().optional().catch(undefined),
    chart: chartModeSchema.optional(),
  }),
  beforeLoad: ({ location }) =>
    requireViewer({ data: { next: location.href } }),
  loader: ({ context }) =>
    context.queryClient.ensureQueryData(
      context.trpc.stats.overview.queryOptions(),
    ),
  head: () => ({ meta: [{ title: "All apps · Glance" }] }),
  component: RouteComponent,
});

function RouteComponent() {
  const { sort, tag, chart } = Route.useSearch();
  return (
    <OverviewPage
      sort={sort ?? "visitors"}
      tag={tag ?? ""}
      chart={chart ?? "visitors"}
    />
  );
}
