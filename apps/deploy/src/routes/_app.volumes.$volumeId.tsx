import { createFileRoute, notFound } from "@tanstack/react-router";
import { TRPCClientError } from "@trpc/client";
import { VolumeDetail } from "~/features/volumes/components/VolumeDetail";

export const Route = createFileRoute("/_app/volumes/$volumeId")({
  head: () => ({ meta: [{ title: "Volume · Orbit" }] }),
  loader: async ({ context, params }) => {
    const volume = context.queryClient
      .ensureQueryData(
        context.trpc.volumes.get.queryOptions({ id: params.volumeId }),
      )
      .catch((error: unknown) => {
        // A volume of another workspace, or a malformed ID, is a 404 page.
        const code =
          error instanceof TRPCClientError
            ? (error.data as { code?: string } | undefined)?.code
            : undefined;
        throw code === "NOT_FOUND" ? notFound() : error;
      });
    await Promise.all([
      volume,
      context.queryClient.ensureQueryData(
        context.trpc.volumes.attachTargets.queryOptions(),
      ),
    ]);
  },
  component: RouteComponent,
});

function RouteComponent() {
  const { volumeId } = Route.useParams();
  return (
    <main className="mx-auto flex w-full max-w-[1280px] flex-col gap-8 px-4 py-6 sm:px-8 lg:py-8">
      <VolumeDetail volumeId={volumeId} />
    </main>
  );
}
