import { createFileRoute } from "@tanstack/react-router";
import { DomainPage } from "~/features/domains/components/DomainPage";
import { notFoundOnMissing } from "~/platform/not-found-on-missing";

export const Route = createFileRoute("/_app/domains/$domainId")({
  loader: ({ context, params }) =>
    notFoundOnMissing(
      context.queryClient.ensureQueryData(
        context.trpc.domains.get.queryOptions({ id: params.domainId }),
      ),
    ),
  head: () => ({ meta: [{ title: "Domain · Soroi Send" }] }),
  component: DomainPage,
});
