import { createFileRoute, notFound } from "@tanstack/react-router";
import { TRPCClientError } from "@trpc/client";
import { LoadBalancerDetail } from "~/features/load-balancers/components/LoadBalancerDetail";

export const Route = createFileRoute("/_app/load-balancers/$loadBalancerId")({
  head: () => ({ meta: [{ title: "Load balancer · Orbit" }] }),
  loader: async ({ context, params }) => {
    await context.queryClient
      .ensureQueryData(
        context.trpc.loadBalancers.get.queryOptions({
          loadBalancerId: params.loadBalancerId,
        }),
      )
      .catch((error: unknown) => {
        // A load balancer of another workspace, or a malformed ID, is a 404 page.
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
  const { loadBalancerId } = Route.useParams();
  return (
    <main className="mx-auto flex w-full max-w-[1280px] flex-col gap-8 px-4 py-6 sm:px-8 lg:py-8">
      <LoadBalancerDetail loadBalancerId={loadBalancerId} />
    </main>
  );
}
