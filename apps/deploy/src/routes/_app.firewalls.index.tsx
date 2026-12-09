import { createFileRoute } from "@tanstack/react-router";
import { FirewallList } from "~/features/firewalls/components/FirewallList";
import { pageTitle } from "~/features/i18n/page-title";

export const Route = createFileRoute("/_app/firewalls/")({
  head: () => ({
    meta: [{ title: pageTitle("pageTitles.firewalls") }],
  }),
  loader: async ({ context }) => {
    await context.queryClient.ensureQueryData(
      context.trpc.firewalls.list.queryOptions(),
    );
  },
  component: RouteComponent,
});

function RouteComponent() {
  return (
    <main className="mx-auto flex w-full max-w-[1280px] flex-col gap-8 px-4 py-6 sm:px-8 lg:py-8">
      <FirewallList />
    </main>
  );
}
