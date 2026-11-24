import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";
import { WorkspacePage } from "~/features/workspaces/components/WorkspacePage";
import { orNotFound } from "~/platform/not-found";

export const Route = createFileRoute("/$ns/")({
  validateSearch: z.object({ tab: z.string().optional() }),
  loaderDeps: ({ search }) => ({ tab: search.tab ?? "" }),
  loader: ({ context, params, deps }) =>
    orNotFound(
      context.queryClient.ensureQueryData(
        context.trpc.workspaces.page.queryOptions({
          slug: params.ns,
          tab: deps.tab,
        }),
      ),
    ),
  head: ({ params, match }) => ({
    meta: [{ title: `${params.ns} · ${match.context.instanceName}` }],
  }),
  component: RouteComponent,
});

function RouteComponent() {
  const { ns } = Route.useParams();
  const { tab } = Route.useSearch();
  return <WorkspacePage key={ns} slug={ns} tab={tab ?? ""} />;
}
