import { createFileRoute } from "@tanstack/react-router";
import { StoragePage } from "~/features/storage/components/StoragePage";

export const Route = createFileRoute("/_app/storage")({
  head: () => ({ meta: [{ title: "Storage · Orbit" }] }),
  loader: async ({ context }) => {
    await Promise.all([
      context.queryClient.ensureQueryData(
        context.trpc.volumes.list.queryOptions(),
      ),
      context.queryClient.ensureQueryData(
        context.trpc.volumes.attachTargets.queryOptions(),
      ),
      context.queryClient.ensureQueryData(
        context.trpc.storageBoxes.list.queryOptions(),
      ),
      // Prices for the file storage rows and the create dialog. Never fails: [] when unavailable.
      context.queryClient.ensureQueryData(
        context.trpc.storageBoxes.types.queryOptions(),
      ),
    ]);
  },
  component: RouteComponent,
});

function RouteComponent() {
  return (
    <main className="mx-auto flex w-full max-w-[1280px] flex-col gap-8 px-4 py-6 sm:px-8 lg:py-8">
      <StoragePage />
    </main>
  );
}
