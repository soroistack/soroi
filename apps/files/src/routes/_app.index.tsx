import { landingHead } from "@soroi/ui";
import { createFileRoute } from "@tanstack/react-router";
import { MyFilesPage } from "~/features/browser/components/MyFilesPage";
import { landingShots } from "~/features/landing/landing-shots";
import { SOROI_DOMAIN } from "~/platform/suite-domain";

import landingCss from "~/features/landing/landing.css?url";

export const Route = createFileRoute("/_app/")({
  loader: ({ context }) =>
    context.landing
      ? undefined
      : Promise.all([
          context.queryClient.ensureQueryData(
            context.trpc.nodes.myFiles.queryOptions(),
          ),
          context.queryClient.ensureQueryData(
            context.trpc.nodes.usage.queryOptions(),
          ),
        ]),
  head: ({ match }) => {
    if (!match.context.landing)
      return { meta: [{ title: "My files · Soroi Files" }] };
    const { meta, links } = landingHead("files", SOROI_DOMAIN, landingShots);
    return { meta, links: [...links, { rel: "stylesheet", href: landingCss }] };
  },
  component: MyFilesPage,
});
