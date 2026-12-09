import { useQuery, useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";
import { initialNewApp } from "~/features/apps/components/new-app-form";
import { NewApp } from "~/features/apps/components/NewApp";
import { pageTitle } from "~/features/i18n/page-title";
import { useT } from "~/features/i18n/use-t";
import { useTRPC } from "~/platform/trpc-client";
import { PageHeader } from "~/ui/PageHeader";

export const Route = createFileRoute("/_app/apps/new")({
  // serverId picks a server. from copies an app's repo and port, e.g. to move it to a new server.
  validateSearch: z.object({
    serverId: z.uuid().optional().catch(undefined),
    from: z.uuid().optional().catch(undefined),
  }),
  loaderDeps: ({ search }) => ({ from: search.from }),
  head: () => ({
    meta: [{ title: pageTitle("pageTitles.newApp") }],
  }),
  loader: async ({ context, deps }) => {
    const { queryClient, trpc } = context;
    await Promise.all([
      queryClient.ensureQueryData(trpc.apps.stack.queryOptions()),
      queryClient.ensureQueryData(trpc.apps.git.connections.queryOptions()),
      queryClient.ensureQueryData(trpc.apps.git.providers.queryOptions()),
      deps.from
        ? queryClient
            .ensureQueryData(trpc.apps.get.queryOptions({ id: deps.from }))
            .catch(() => undefined)
        : undefined,
      // Prices come from Hetzner. Without them only "New small server" is off.
      queryClient
        .ensureQueryData(trpc.projects.launchOptions.queryOptions())
        .catch(() => undefined),
    ]);
  },
  component: RouteComponent,
});

function RouteComponent() {
  const t = useT();
  const { serverId, from } = Route.useSearch();
  const trpc = useTRPC();
  const { data: stack } = useSuspenseQuery(trpc.apps.stack.queryOptions());
  // client-query: the loader prefetched the app to copy. One that no longer exists leaves the
  // form blank instead of failing the page.
  const source = useQuery({
    ...trpc.apps.get.queryOptions({ id: from ?? "" }),
    enabled: Boolean(from),
  }).data;
  const fromDetail = source
    ? {
        name: source.name,
        git: source.git
          ? {
              connectionId: source.git.connectionId,
              repo: source.git.repo,
              branch: source.git.branch,
            }
          : null,
        port: source.settings.port,
      }
    : undefined;

  return (
    <main className="mx-auto flex w-full max-w-[1280px] flex-col gap-6 px-4 py-6 sm:px-8 lg:py-8">
      <PageHeader
        title={
          source
            ? t("routes.appsNew.moveTitle", { name: source.name })
            : t("routes.appsNew.title")
        }
        description={
          source
            ? t("routes.appsNew.moveDescription")
            : t("routes.appsNew.description")
        }
      />
      <NewApp
        initial={initialNewApp({
          serverId,
          appServerIds: stack.servers
            .filter(
              (server) =>
                server.appServer && server.appServer.status !== "failed",
            )
            .map((server) => server.id),
          from: fromDetail,
        })}
      />
    </main>
  );
}
