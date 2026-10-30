import { createFileRoute, notFound } from "@tanstack/react-router";
import { TRPCClientError } from "@trpc/client";
import { ZoneDetail } from "~/features/dns/components/ZoneDetail";

export const Route = createFileRoute("/_app/domains/$zoneId")({
  head: () => ({ meta: [{ title: "Domain · Orbit" }] }),
  loader: async ({ context, params }) => {
    await context.queryClient
      .ensureQueryData(
        context.trpc.dns.get.queryOptions({ zoneId: params.zoneId }),
      )
      .then(() =>
        context.queryClient.ensureQueryData(
          context.trpc.domains.registrationForZone.queryOptions({
            zoneId: params.zoneId,
          }),
        ),
      )
      .catch((error: unknown) => {
        // A zone of another workspace, or a malformed ID, is a 404 page.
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
  const { zoneId } = Route.useParams();
  return (
    <main className="mx-auto flex w-full max-w-[1280px] flex-col gap-8 px-4 py-6 sm:px-8 lg:py-8">
      <ZoneDetail zoneId={zoneId} />
    </main>
  );
}
