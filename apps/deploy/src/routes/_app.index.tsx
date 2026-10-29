import { createFileRoute } from "@tanstack/react-router";
import { LocationList } from "~/features/locations/components/LocationList";
import { OverviewHero } from "~/features/shell/components/OverviewHero";

export const Route = createFileRoute("/_app/")({
  loader: async ({ context }) => {
    await context.queryClient.ensureQueryData(
      context.trpc.locations.list.queryOptions(),
    );
  },
  component: RouteComponent,
});

function RouteComponent() {
  return (
    <main className="mx-auto flex w-full max-w-[1280px] flex-col gap-10 px-4 py-6 sm:px-8 lg:py-8">
      <OverviewHero />
      <section
        aria-labelledby="locations-heading"
        className="flex flex-col gap-4"
      >
        <h2
          id="locations-heading"
          className="font-display text-fg text-lg font-medium tracking-tight"
        >
          Ground stations
        </h2>
        <LocationList />
      </section>
    </main>
  );
}
