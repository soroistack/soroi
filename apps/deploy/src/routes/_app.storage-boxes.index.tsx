import { createFileRoute } from "@tanstack/react-router";
import { StorageBoxList } from "~/features/storage-boxes/components/StorageBoxList";

export const Route = createFileRoute("/_app/storage-boxes/")({
  head: () => ({ meta: [{ title: "Storage boxes · Orbit" }] }),
  loader: async ({ context }) => {
    await context.queryClient.ensureQueryData(
      context.trpc.storageBoxes.list.queryOptions(),
    );
  },
  component: RouteComponent,
});

function RouteComponent() {
  return (
    <main className="mx-auto flex w-full max-w-[1280px] flex-col gap-8 px-4 py-6 sm:px-8 lg:py-8">
      <StorageBoxList />
    </main>
  );
}
