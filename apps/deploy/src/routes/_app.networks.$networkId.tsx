import { createFileRoute, notFound } from "@tanstack/react-router";
import { TRPCClientError } from "@trpc/client";
import { NetworkDetail } from "~/features/networks/components/NetworkDetail";

export const Route = createFileRoute("/_app/networks/$networkId")({
  head: () => ({ meta: [{ title: "Network · Orbit" }] }),
  loader: async ({ context, params }) => {
    await context.queryClient
      .ensureQueryData(
        context.trpc.networks.get.queryOptions({ networkId: params.networkId }),
      )
      .catch((error: unknown) => {
        // A network of another workspace, or a malformed ID, is a 404 page.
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
  const { networkId } = Route.useParams();
  return (
    <main className="mx-auto flex w-full max-w-[1280px] flex-col gap-8 px-4 py-6 sm:px-8 lg:py-8">
      <NetworkDetail networkId={networkId} />
    </main>
  );
}
