import { createFileRoute } from "@tanstack/react-router";
import { FirewallDetail } from "~/features/firewalls/components/FirewallDetail";
import { pageTitle } from "~/features/i18n/page-title";
import { notFoundOnMissing } from "~/platform/route-errors";

export const Route = createFileRoute("/_app/firewalls/$firewallId")({
  head: () => ({
    meta: [{ title: pageTitle("pageTitles.firewall") }],
  }),
  loader: async ({ context, params }) => {
    await context.queryClient
      .ensureQueryData(
        context.trpc.firewalls.get.queryOptions({
          firewallId: params.firewallId,
        }),
      )
      // A firewall of another workspace, Dokkr's own firewall or a malformed ID is a 404 page.
      .catch(notFoundOnMissing);
  },
  component: RouteComponent,
});

function RouteComponent() {
  const { firewallId } = Route.useParams();
  return (
    <main className="mx-auto flex w-full max-w-[1280px] flex-col gap-8 px-4 py-6 sm:px-8 lg:py-8">
      <FirewallDetail firewallId={firewallId} />
    </main>
  );
}
