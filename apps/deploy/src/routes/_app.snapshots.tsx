import { createFileRoute } from "@tanstack/react-router";
import { SnapshotList } from "~/features/snapshots/components/SnapshotList";

export const Route = createFileRoute("/_app/snapshots")({
  head: () => ({ meta: [{ title: "Snapshots · Orbit" }] }),
  loader: async ({ context }) => {
    await Promise.all([
      context.queryClient.ensureQueryData(
        context.trpc.snapshots.list.queryOptions(),
      ),
      context.queryClient.ensureQueryData(
        context.trpc.snapshots.servers.queryOptions(),
      ),
    ]);
  },
  component: RouteComponent,
});

function RouteComponent() {
  return (
    <main className="mx-auto flex w-full max-w-[1280px] flex-col gap-8 px-4 py-6 sm:px-8 lg:py-8">
      <SnapshotList />
    </main>
  );
}
