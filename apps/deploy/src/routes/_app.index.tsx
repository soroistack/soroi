import { createFileRoute } from "@tanstack/react-router";
import { DokkrHostCard } from "~/features/dokkr-host/components/DokkrHostCard";
import { HomeHero } from "~/features/home/components/HomeHero";
import { orbitSelectionSchema } from "~/features/home/components/orbit-selection";
import { RecentDeploys } from "~/features/home/components/RecentDeploys";
import { LandingPage } from "~/features/landing/components/LandingPage";
import { landingHead } from "~/features/landing/landing-head";
import { StockWaitList } from "~/features/servers/components/StockWaitList";

export const Route = createFileRoute("/_app/")({
  validateSearch: orbitSelectionSchema,
  loader: async ({ context }) => {
    if (!context.user) return { landing: true };
    await Promise.all([
      context.queryClient.ensureQueryData(
        context.trpc.apps.stack.queryOptions(),
      ),
      context.queryClient.ensureQueryData(
        context.trpc.dokkrHost.status.queryOptions(),
      ),
      context.queryClient.ensureQueryData(
        context.trpc.servers.stockWaits.queryOptions(),
      ),
    ]);
    return { landing: false };
  },
  head: ({ loaderData }) => (loaderData?.landing ? landingHead() : {}),
  component: RouteComponent,
});

function RouteComponent() {
  const { user } = Route.useRouteContext();
  const { focus, app } = Route.useSearch();
  if (!user) return <LandingPage />;
  return (
    <main className="mx-auto flex w-full max-w-[1280px] flex-col gap-8 px-4 py-6 sm:px-8 lg:py-8">
      <HomeHero selection={{ focus, app }} />
      <StockWaitList />
      <RecentDeploys />
      <DokkrHostCard />
    </main>
  );
}
