import { createFileRoute } from "@tanstack/react-router";
import { PlacementGroupList } from "~/features/placement-groups/components/PlacementGroupList";

export const Route = createFileRoute("/_app/placement-groups")({
  head: () => ({ meta: [{ title: "Placement groups · Orbit" }] }),
  loader: async ({ context }) => {
    await context.queryClient.ensureQueryData(
      context.trpc.placementGroups.list.queryOptions(),
    );
  },
  component: RouteComponent,
});

function RouteComponent() {
  return (
    <main className="mx-auto flex w-full max-w-[1280px] flex-col gap-8 px-4 py-6 sm:px-8 lg:py-8">
      <PlacementGroupList />
    </main>
  );
}
