import { createFileRoute } from "@tanstack/react-router";
import { HomeHero } from "~/features/home/components/HomeHero";
import { QuickLaunch } from "~/features/home/components/QuickLaunch";
import { YourSetup } from "~/features/home/components/YourSetup";

export const Route = createFileRoute("/_app/")({
  loader: async ({ context }) => {
    const { queryClient, trpc } = context;
    await Promise.all([
      queryClient.ensureQueryData(trpc.locations.list.queryOptions()),
      queryClient.ensureQueryData(trpc.home.setup.queryOptions()),
      queryClient.ensureQueryData(trpc.servers.list.queryOptions()),
      queryClient.ensureQueryData(trpc.sshKeys.list.queryOptions()),
      queryClient.ensureQueryData(trpc.databases.list.queryOptions()),
      queryClient.ensureQueryData(trpc.volumes.list.queryOptions()),
      queryClient.ensureQueryData(trpc.storageBoxes.list.queryOptions()),
      // Prices come from Hetzner. Without them the cards show a notice, not an error page.
      queryClient
        .ensureQueryData(trpc.projects.launchOptions.queryOptions())
        .catch(() => undefined),
    ]);
  },
  component: RouteComponent,
});

function RouteComponent() {
  return (
    <main className="mx-auto flex w-full max-w-[1280px] flex-col gap-8 px-4 py-6 sm:px-8 lg:py-8">
      <HomeHero />
      <QuickLaunch />
      <YourSetup />
    </main>
  );
}
