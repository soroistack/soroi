import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";
import {
  APP_TABS,
  DEPLOYS_PAGE_SIZE,
} from "~/features/apps/components/app-tabs";
import { AppDetail } from "~/features/apps/components/AppDetail";

export const Route = createFileRoute("/_app/apps/$appId")({
  // deployment opens that deploy's live log above the tabs, e.g. right after a deploy starts.
  validateSearch: z.object({
    tab: z.enum(APP_TABS).optional().catch(undefined),
    deployment: z.uuid().optional().catch(undefined),
  }),
  head: () => ({ meta: [{ title: "App · Dokkr" }] }),
  // The open tab and deploy decide what else the page shows first.
  loaderDeps: ({ search }) => ({
    tab: search.tab,
    deployment: search.deployment,
  }),
  loader: async ({ context, params, deps }) => {
    const { queryClient, trpc } = context;
    const app = queryClient.ensureQueryData(
      trpc.apps.get.queryOptions({ id: params.appId }),
    );
    const serverId =
      deps.tab === "metrics" ? (await app).server?.id : undefined;
    await Promise.all([
      app,
      deps.tab === "settings"
        ? queryClient.ensureQueryData(trpc.apps.stack.queryOptions())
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
      queryClient.prefetchInfiniteQuery(
        trpc.apps.deployments.infiniteQueryOptions(
          { appId: params.appId, limit: DEPLOYS_PAGE_SIZE },
          { getNextPageParam: (page) => page.nextCursor },
        ),
      ),
    ]);
  },
  component: RouteComponent,
});

function RouteComponent() {
  const { appId } = Route.useParams();
  const { tab, deployment } = Route.useSearch();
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
