import { createFileRoute, notFound } from "@tanstack/react-router";
import { TRPCClientError } from "@trpc/client";
import { StorageBoxDetail } from "~/features/storage-boxes/components/StorageBoxDetail";

export const Route = createFileRoute("/_app/storage-boxes/$storageBoxId")({
  head: () => ({ meta: [{ title: "Storage box · Orbit" }] }),
  loader: async ({ context, params }) => {
    await context.queryClient
      .ensureQueryData(
        context.trpc.storageBoxes.get.queryOptions({
          storageBoxId: params.storageBoxId,
        }),
      )
      .catch((error: unknown) => {
        // A box of another workspace, or a malformed ID, is a 404 page.
        const code =
          error instanceof TRPCClientError
            ? (error.data as { code?: string } | undefined)?.code
            : undefined;
        throw code === "NOT_FOUND" ? notFound() : error;
      });
  },
  component: RouteComponent,
});

function RouteComponent() {
  const { storageBoxId } = Route.useParams();
  return (
    <main className="mx-auto flex w-full max-w-[1280px] flex-col gap-8 px-4 py-6 sm:px-8 lg:py-8">
      <StorageBoxDetail storageBoxId={storageBoxId} />
    </main>
  );
}
