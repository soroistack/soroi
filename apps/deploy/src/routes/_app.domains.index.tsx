import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";
import { ZoneList } from "~/features/dns/components/ZoneList";
import { DomainSearch } from "~/features/domains/components/DomainSearch";
import { TransferDomainPanel } from "~/features/domains/components/TransferDomainPanel";
import { searchDomainsInput } from "~/features/domains/domains";

export const Route = createFileRoute("/_app/domains/")({
  // ?q= starts a search, e.g. from the Home domain card. ?transfer= opens the transfer dialog.
  validateSearch: z.object({
    q: z.string().max(253).optional().catch(undefined),
    transfer: z.string().max(253).optional().catch(undefined),
  }),
  loaderDeps: ({ search }) => ({ q: search.q }),
  head: () => ({ meta: [{ title: "Domains · Orbit" }] }),
  loader: async ({ context, deps }) => {
    const query = searchDomainsInput.safeParse({ query: deps.q ?? "" });
    await Promise.all([
      // ?q= shows its results on first paint. The registrar may fail; the search shows why.
      query.success
        ? context.queryClient
            .ensureQueryData(
              context.trpc.domains.search.queryOptions(query.data, {
                staleTime: 60_000,
              }),
            )
            .catch(() => undefined)
        : null,
      context.queryClient.ensureQueryData(context.trpc.dns.list.queryOptions()),
      context.queryClient.ensureQueryData(
        context.trpc.domains.registrations.queryOptions(),
      ),
      context.queryClient.ensureQueryData(
        context.trpc.domains.contact.queryOptions(),
      ),
      context.queryClient.ensureQueryData(
        context.trpc.domains.transfers.queryOptions(),
      ),
      context.queryClient.ensureQueryData(
        context.trpc.billing.overview.queryOptions(),
      ),
    ]);
  },
  component: RouteComponent,
});

function RouteComponent() {
  const { q, transfer } = Route.useSearch();
  return (
    <main className="mx-auto flex w-full max-w-[1280px] flex-col gap-8 px-4 py-6 sm:px-8 lg:py-8">
      <ZoneList
        search={
          <>
            <DomainSearch initialQuery={q ?? ""} />
            <TransferDomainPanel initialDomain={transfer} />
          </>
        }
      />
    </main>
  );
}
