import { createFileRoute } from "@tanstack/react-router";
import { ZoneList } from "~/features/dns/components/ZoneList";

export const Route = createFileRoute("/_app/domains/")({
  head: () => ({ meta: [{ title: "Domains · Orbit" }] }),
  loader: async ({ context }) => {
    await context.queryClient.ensureQueryData(
      context.trpc.dns.list.queryOptions(),
    );
  },
  component: RouteComponent,
});

function RouteComponent() {
  return (
    <main className="mx-auto flex w-full max-w-[1280px] flex-col gap-8 px-4 py-6 sm:px-8 lg:py-8">
      <ZoneList />
    </main>
  );
}
