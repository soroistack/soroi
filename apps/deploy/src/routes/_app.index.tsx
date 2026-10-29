import { createFileRoute } from "@tanstack/react-router";
import { LocationList } from "~/features/locations/components/LocationList";

export const Route = createFileRoute("/")({
  loader: async ({ context }) => {
    await context.queryClient.ensureQueryData(
      context.trpc.locations.list.queryOptions(),
    );
  },
  component: RouteComponent,
});

function RouteComponent() {
  return (
    <main className="mx-auto flex max-w-5xl flex-col gap-8 px-4 py-16">
      <h1 className="text-4xl font-semibold tracking-tight">Orbit</h1>
      <LocationList />
    </main>
  );
}
