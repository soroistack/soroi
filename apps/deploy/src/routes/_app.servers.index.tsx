import { createFileRoute } from "@tanstack/react-router";
import { ServerList } from "~/features/servers/components/ServerList";
import { pageTitle } from "~/features/i18n/page-title";

export const Route = createFileRoute("/_app/servers/")({
  head: () => ({
    meta: [{ title: pageTitle("pageTitles.servers") }],
  }),
  loader: async ({ context }) => {
    await Promise.all([
      context.queryClient.ensureQueryData(
        context.trpc.servers.list.queryOptions(),
      ),
      context.queryClient.ensureQueryData(
        context.trpc.servers.stockWaits.queryOptions(),
      ),
      context.queryClient.ensureQueryData(
        context.trpc.dokkrHost.app.queryOptions(),
      ),
      // The app count per server.
      context.queryClient.ensureQueryData(
        context.trpc.apps.list.queryOptions(),
      ),
      // CPU and memory per server.
      context.queryClient.ensureQueryData(
        context.trpc.apps.stack.queryOptions(),
      ),
    ]);
  },
  component: RouteComponent,
});

function RouteComponent() {
  return (
    <main className="mx-auto flex w-full max-w-[1280px] flex-col gap-8 px-4 py-6 sm:px-8 lg:py-8">
      <ServerList />
    </main>
  );
}
