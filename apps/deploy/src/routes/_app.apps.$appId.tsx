import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";
import {
  LEVEL_FILTERS,
  LOGS_PAGE_SIZE,
  logFiltersSchema,
} from "~/features/app-logs/app-logs";
import {
  APP_TABS,
  DEPLOYS_PAGE_SIZE,
} from "~/features/apps/components/app-tabs";
import { AppDetail } from "~/features/apps/components/AppDetail";
import { pageTitle } from "~/features/i18n/page-title";
import { notFoundOnMissing } from "~/platform/route-errors";

export const Route = createFileRoute("/_app/apps/$appId")({
  // deployment opens that deploy's live log above the tabs, e.g. right after a deploy starts.
  // q, level and stream filter the Logs tab.
  validateSearch: z.object({
    tab: z.enum(APP_TABS).optional().catch(undefined),
    deployment: z.uuid().optional().catch(undefined),
    q: logFiltersSchema.shape.q.catch(undefined),
    level: z.enum(LEVEL_FILTERS).exclude(["all"]).optional().catch(undefined),
    stream: logFiltersSchema.shape.stream.catch(undefined),
  }),
  head: () => ({
    meta: [{ title: pageTitle("pageTitles.app") }],
  }),
  // The open tab and deploy decide what else the page shows first.
  loaderDeps: ({ search }) => ({
    tab: search.tab,
    deployment: search.deployment,
    logs:
      search.tab === "logs"
        ? { q: search.q, level: search.level, stream: search.stream }
        : null,
  }),
  loader: async ({ context, params, deps }) => {
    const { queryClient, trpc } = context;
    const app = queryClient
      .ensureQueryData(trpc.apps.get.queryOptions({ id: params.appId }))
      .catch(notFoundOnMissing);
    const serverId =
      deps.tab === "metrics" ? (await app).server?.id : undefined;
    await Promise.all([
      app,
      deps.tab === "settings"
        ? queryClient.ensureQueryData(trpc.apps.stack.queryOptions())
        : null,
      deps.tab === "settings"
        ? queryClient.ensureQueryData(trpc.apps.git.connections.queryOptions())
        : null,
      deps.tab === "settings"
        ? queryClient
            .ensureQueryData(trpc.buckets.access.queryOptions())
            .then((access) =>
              access.allowed
                ? queryClient.ensureQueryData(
                    trpc.buckets.forApp.queryOptions({ appId: params.appId }),
                  )
                : null,
            )
        : null,
      deps.tab === "settings"
        ? queryClient.ensureQueryData(
            trpc.offsiteBackups.forApp.queryOptions({ appId: params.appId }),
          )
        : null,
      deps.tab === "ci"
        ? queryClient.ensureQueryData(
            trpc.apps.ciSnippets.queryOptions({ appId: params.appId }),
          )
        : null,
      serverId
        ? queryClient.ensureQueryData(
            trpc.apps.serverSummary.queryOptions({ serverId }),
          )
        : null,
      // A deploy that no longer exists shows an alert in its panel, not an error page.
      deps.deployment
        ? queryClient
            .ensureQueryData(
              trpc.apps.deployment.queryOptions({ id: deps.deployment }),
            )
            .catch(() => undefined)
        : null,
      queryClient.ensureQueryData(
        trpc.appDatabases.forApp.queryOptions({ appId: params.appId }),
      ),
      deps.logs
        ? queryClient.prefetchInfiniteQuery(
            trpc.appLogs.list.infiniteQueryOptions(
              { appId: params.appId, ...deps.logs, limit: LOGS_PAGE_SIZE },
              { getNextPageParam: (page) => page.nextCursor },
            ),
          )
        : null,
      queryClient.prefetchInfiniteQuery(
        trpc.apps.deployments.infiniteQueryOptions(
          { appId: params.appId, limit: DEPLOYS_PAGE_SIZE },
          { getNextPageParam: (page) => page.nextCursor },
        ),
      ),
    ]).catch(notFoundOnMissing);
  },
  component: RouteComponent,
});

function RouteComponent() {
  const { appId } = Route.useParams();
  const { tab, deployment, q, level, stream } = Route.useSearch();
  const navigate = Route.useNavigate();

  return (
    <main className="mx-auto flex w-full max-w-[1280px] flex-col gap-8 px-4 py-6 sm:px-8 lg:py-8">
      <AppDetail
        appId={appId}
        tab={tab ?? "deploys"}
        deploymentId={deployment ?? null}
        onTabChange={(next) =>
          void navigate({
            search: (previous) => ({
              ...previous,
              tab: next === "deploys" ? undefined : next,
            }),
            replace: true,
          })
        }
        logFilters={{ q, level, stream }}
        onLogFiltersChange={(change) =>
          void navigate({
            search: (previous) => {
              const next = { ...previous, ...change };
              return {
                ...next,
                level: next.level === "all" ? undefined : next.level,
              };
            },
            replace: true,
          })
        }
        onDeploymentChange={(next) =>
          void navigate({
            search: (previous) => ({
              ...previous,
              deployment: next ?? undefined,
            }),
            replace: true,
          })
        }
      />
    </main>
  );
}
