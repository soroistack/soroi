import { createFileRoute } from "@tanstack/react-router";
import { IpList } from "~/features/ips/components/IpList";

export const Route = createFileRoute("/_app/ips")({
  head: () => ({ meta: [{ title: "IPs · Orbit" }] }),
  loader: async ({ context }) => {
    await Promise.all([
      context.queryClient.ensureQueryData(context.trpc.ips.list.queryOptions()),
      context.queryClient.ensureQueryData(
        context.trpc.ips.prices.queryOptions(),
      ),
    ]);
  },
  component: RouteComponent,
});

function RouteComponent() {
  return (
    <main className="mx-auto flex w-full max-w-[1280px] flex-col gap-8 px-4 py-6 sm:px-8 lg:py-8">
      <IpList />
    </main>
  );
}
