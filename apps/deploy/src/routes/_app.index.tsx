import { createFileRoute } from "@tanstack/react-router";
import { HomeHero } from "~/features/home/components/HomeHero";
import { orbitSelectionSchema } from "~/features/home/components/orbit-selection";
import { RecentDeploys } from "~/features/home/components/RecentDeploys";

export const Route = createFileRoute("/_app/")({
  validateSearch: orbitSelectionSchema,
  loader: async ({ context }) => {
    await context.queryClient.ensureQueryData(
      context.trpc.apps.stack.queryOptions(),
    );
  },
  component: RouteComponent,
});

function RouteComponent() {
  const { focus, app } = Route.useSearch();
  return (
    <main className="mx-auto flex w-full max-w-[1280px] flex-col gap-8 px-4 py-6 sm:px-8 lg:py-8">
      <HomeHero selection={{ focus, app }} />
      <RecentDeploys />
    </main>
  );
}
