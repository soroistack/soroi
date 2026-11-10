import { createFileRoute, notFound } from "@tanstack/react-router";
import { TRPCClientError } from "@trpc/client";
import { FirewallDetail } from "~/features/firewalls/components/FirewallDetail";

export const Route = createFileRoute("/_app/firewalls/$firewallId")({
  head: () => ({ meta: [{ title: "Firewall · Dokkr" }] }),
  loader: async ({ context, params }) => {
    await context.queryClient
      .ensureQueryData(
        context.trpc.firewalls.get.queryOptions({
          firewallId: params.firewallId,
        }),
      )
      .catch((error: unknown) => {
        // A firewall of another workspace, Dokkr's own firewall or a malformed ID is a 404 page.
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
  const { firewallId } = Route.useParams();
  return (
    <main className="mx-auto flex w-full max-w-[1280px] flex-col gap-8 px-4 py-6 sm:px-8 lg:py-8">
      <FirewallDetail firewallId={firewallId} />
    </main>
  );
}
