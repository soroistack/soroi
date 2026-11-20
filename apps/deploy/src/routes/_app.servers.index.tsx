import { createFileRoute } from "@tanstack/react-router";
import { DokkrHostCard } from "~/features/dokkr-host/components/DokkrHostCard";
import { ServerList } from "~/features/servers/components/ServerList";

export const Route = createFileRoute("/_app/servers/")({
  head: () => ({ meta: [{ title: "Servers · Dokkr" }] }),
  loader: async ({ context }) => {
    await Promise.all([
      context.queryClient.ensureQueryData(
        context.trpc.servers.list.queryOptions(),
      ),
      context.queryClient.ensureQueryData(
        context.trpc.servers.stockWaits.queryOptions(),
      ),
      context.queryClient.ensureQueryData(
        context.trpc.dokkrHost.status.queryOptions(),
      ),
      // The app count per server.
      context.queryClient.ensureQueryData(
        context.trpc.apps.list.queryOptions(),
      ),
    ]);
  },
  component: RouteComponent,
});

function RouteComponent() {
  return (
    <main className="mx-auto flex w-full max-w-[1280px] flex-col gap-8 px-4 py-6 sm:px-8 lg:py-8">
      <ServerList />
      <DokkrHostCard />
    </main>
  );
}
