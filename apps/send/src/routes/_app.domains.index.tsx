import { createFileRoute } from "@tanstack/react-router";
import { DomainsPage } from "~/features/domains/components/DomainsPage";

export const Route = createFileRoute("/_app/domains/")({
  loader: ({ context }) =>
    context.queryClient.ensureQueryData(
      context.trpc.domains.list.queryOptions(),
    ),
  head: () => ({ meta: [{ title: "Domains · Soroi Send" }] }),
  component: DomainsPage,
});
