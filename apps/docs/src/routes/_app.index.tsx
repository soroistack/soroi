import { landingHead } from "@soroi/ui";
import { createFileRoute } from "@tanstack/react-router";
import { DocumentsPage } from "~/features/documents/components/DocumentsPage";
import { landingShots } from "~/features/landing/landing-shots";
import { SOROI_DOMAIN } from "~/platform/suite-domain";

export const Route = createFileRoute("/_app/")({
  loader: ({ context }) =>
    context.landing
      ? undefined
      : context.queryClient.ensureQueryData(
          context.trpc.documents.list.queryOptions(),
        ),
  head: ({ match }) =>
    match.context.landing
      ? landingHead("docs", SOROI_DOMAIN, landingShots)
      : { meta: [{ title: "Documents · Soroi Docs" }] },
  component: DocumentsPage,
});
