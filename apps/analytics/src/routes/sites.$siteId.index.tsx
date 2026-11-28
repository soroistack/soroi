import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";
import { requireViewer } from "~/features/accounts/session";
import { SitePage } from "~/features/stats/components/SitePage";
import { rangeSchema } from "~/features/stats/stats";

export const Route = createFileRoute("/sites/$siteId/")({
  validateSearch: z.object({ range: rangeSchema.optional() }),
  beforeLoad: ({ location }) =>
    requireViewer({ data: { next: location.href } }),
  loaderDeps: ({ search }) => ({ range: search.range ?? "7d" }),
  loader: async ({ context, params, deps }) => {
    const data = await context.queryClient.ensureQueryData(
      context.trpc.stats.site.queryOptions({
        siteId: params.siteId,
        range: deps.range,
      }),
    );
    return { name: data.site.name };
  },
  head: ({ loaderData }) => ({
    meta: [{ title: `${loaderData?.name ?? "App"} · Soroi Analytics` }],
  }),
  component: RouteComponent,
});

function RouteComponent() {
  const { siteId } = Route.useParams();
  const { range } = Route.useSearch();
  return <SitePage siteId={siteId} range={range ?? "7d"} />;
}
