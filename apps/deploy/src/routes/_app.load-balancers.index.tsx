import { createFileRoute } from "@tanstack/react-router";
import { LoadBalancerList } from "~/features/load-balancers/components/LoadBalancerList";

export const Route = createFileRoute("/_app/load-balancers/")({
  head: () => ({ meta: [{ title: "Load balancers · Orbit" }] }),
  loader: async ({ context }) => {
    await context.queryClient.ensureQueryData(
      context.trpc.loadBalancers.list.queryOptions(),
    );
  },
  component: RouteComponent,
});

function RouteComponent() {
  return (
    <main className="mx-auto flex w-full max-w-[1280px] flex-col gap-8 px-4 py-6 sm:px-8 lg:py-8">
      <LoadBalancerList />
    </main>
  );
}
