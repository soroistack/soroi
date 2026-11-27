import { createFileRoute } from "@tanstack/react-router";
import { LimitSuggestions } from "~/features/apps/components/LimitSuggestions";
import { HomeHero } from "~/features/home/components/HomeHero";
import { RecentDeploys } from "~/features/home/components/RecentDeploys";
import { stackSelectionSchema } from "~/features/home/components/stack-selection";
import { LandingPage } from "~/features/landing/components/LandingPage";
import { landingHead } from "~/features/landing/landing-head";
import { PatchActivityNote } from "~/features/patching/components/PatchActivityNote";
import { StockWaitList } from "~/features/servers/components/StockWaitList";

export const Route = createFileRoute("/_app/")({
  validateSearch: stackSelectionSchema,
  loader: async ({ context }) => {
    if (!context.user) return { landing: true };
    await Promise.all([
      context.queryClient.ensureQueryData(
        context.trpc.apps.stack.queryOptions(),
      ),
      context.queryClient.ensureQueryData(
        context.trpc.dokkrHost.app.queryOptions(),
      ),
      context.queryClient.ensureQueryData(
        context.trpc.servers.stockWaits.queryOptions(),
      ),
      context.queryClient.ensureQueryData(
        context.trpc.patching.overview.queryOptions(),
      ),
      context.queryClient.ensureQueryData(
        context.trpc.apps.limitSuggestions.queryOptions(),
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
      <LimitSuggestions />
      <StockWaitList />
      <RecentDeploys />
      <PatchActivityNote />
    </main>
  );
}
