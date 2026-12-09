import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";
import { pageTitle } from "~/features/i18n/page-title";
import { ServerDetail } from "~/features/servers/components/ServerDetail";
import {
  DEFAULT_METRIC_WINDOW,
  LIVE_HOST_WINDOW,
} from "~/features/servers/servers";
import { notFoundOnMissing } from "~/platform/route-errors";

export const Route = createFileRoute("/_app/servers/$serverId")({
  head: () => ({
    meta: [{ title: pageTitle("pageTitles.server") }],
  }),
  // The plan whose progress the page shows, e.g. right after a launch.
  validateSearch: z.object({
    plan: z.uuid().optional().catch(undefined),
  }),
  loader: async ({ context, params }) => {
    const { queryClient, trpc } = context;
    const id = params.serverId;
    await Promise.all([
      queryClient.ensureQueryData(trpc.servers.get.queryOptions({ id })),
      queryClient.ensureQueryData(
        trpc.apps.serverSummary.queryOptions({ serverId: id }),
      ),
      queryClient.ensureQueryData(trpc.dokkrHost.app.queryOptions()),
      // Deploy markers on the live charts.
      queryClient.ensureQueryData(trpc.apps.list.queryOptions()),
      queryClient.ensureQueryData(trpc.apps.recentDeployments.queryOptions()),
      queryClient.ensureQueryData(
        trpc.servers.deployMarks.queryOptions({
          id,
          window: DEFAULT_METRIC_WINDOW,
        }),
      ),
      ...[...new Set([DEFAULT_METRIC_WINDOW, LIVE_HOST_WINDOW])].map((window) =>
        queryClient.ensureQueryData(
          trpc.servers.hostHistory.queryOptions({ id, window }),
        ),
      ),
      ...(["cpu", "network"] as const).map((type) =>
        queryClient.ensureQueryData(
          trpc.servers.metrics.queryOptions({
            id,
            type,
            window: DEFAULT_METRIC_WINDOW,
          }),
        ),
      ),
    ]).catch(notFoundOnMissing);
  },
  component: RouteComponent,
});

function RouteComponent() {
  const { serverId } = Route.useParams();
  const { plan } = Route.useSearch();
  const navigate = Route.useNavigate();

  return (
    <main className="mx-auto flex w-full max-w-[1280px] flex-col gap-8 px-4 py-6 sm:px-8 lg:py-8">
      <ServerDetail
        serverId={serverId}
        planId={plan ?? null}
        onPlanChange={(next) =>
          void navigate({
            search: { plan: next ?? undefined },
            replace: true,
          })
        }
      />
    </main>
  );
}
