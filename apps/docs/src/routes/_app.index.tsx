import { landingHead } from "@soroi/ui";
import { createFileRoute } from "@tanstack/react-router";
import { DocumentsPage } from "~/features/documents/components/DocumentsPage";
import { landingShots } from "~/features/landing/landing-shots";
import { SOROI_DOMAIN } from "~/platform/suite-domain";

import landingCss from "~/features/landing/landing.css?url";

export const Route = createFileRoute("/_app/")({
  loader: ({ context }) =>
    context.landing
      ? undefined
      : context.queryClient.ensureQueryData(
          context.trpc.documents.list.queryOptions(),
        ),
  head: ({ match }) => {
    if (!match.context.landing)
      return { meta: [{ title: "Documents · Soroi Docs" }] };
    const { meta, links } = landingHead("docs", SOROI_DOMAIN, landingShots);
    return { meta, links: [...links, { rel: "stylesheet", href: landingCss }] };
  },
  component: DocumentsPage,
});
