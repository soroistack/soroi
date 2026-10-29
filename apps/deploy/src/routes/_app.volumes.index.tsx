import { createFileRoute } from "@tanstack/react-router";
import { VolumeList } from "~/features/volumes/components/VolumeList";

export const Route = createFileRoute("/_app/volumes/")({
  head: () => ({ meta: [{ title: "Volumes · Orbit" }] }),
  loader: async ({ context }) => {
    await Promise.all([
      context.queryClient.ensureQueryData(
        context.trpc.volumes.list.queryOptions(),
      ),
      context.queryClient.ensureQueryData(
        context.trpc.volumes.attachTargets.queryOptions(),
      ),
    ]);
  },
  component: RouteComponent,
});

function RouteComponent() {
  return (
    <main className="mx-auto flex w-full max-w-[1280px] flex-col gap-8 px-4 py-6 sm:px-8 lg:py-8">
      <VolumeList />
    </main>
  );
}
