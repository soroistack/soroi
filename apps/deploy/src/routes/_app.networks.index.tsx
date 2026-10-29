import { createFileRoute } from "@tanstack/react-router";
import { NetworkList } from "~/features/networks/components/NetworkList";

export const Route = createFileRoute("/_app/networks/")({
  head: () => ({ meta: [{ title: "Networks · Orbit" }] }),
  loader: async ({ context }) => {
    await context.queryClient.ensureQueryData(
      context.trpc.networks.list.queryOptions(),
    );
  },
  component: RouteComponent,
});

function RouteComponent() {
  return (
    <main className="mx-auto flex w-full max-w-[1280px] flex-col gap-8 px-4 py-6 sm:px-8 lg:py-8">
      <NetworkList />
    </main>
  );
}
