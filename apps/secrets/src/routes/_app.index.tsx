import { landingHead } from "@soroi/ui";
import { createFileRoute } from "@tanstack/react-router";
import { landingShots } from "~/features/landing/landing-shots";
import { ProjectsPage } from "~/features/projects/components/ProjectsPage";
import { SOROI_DOMAIN } from "~/platform/suite-domain";

import landingCss from "~/features/landing/landing.css?url";

export const Route = createFileRoute("/_app/")({
  loader: ({ context }) =>
    context.landing
      ? undefined
      : context.queryClient.ensureQueryData(
          context.trpc.projects.list.queryOptions(),
        ),
  head: ({ match }) => {
    if (!match.context.landing)
      return { meta: [{ title: "Projects · Soroi Secrets" }] };
    const { meta, links } = landingHead("secrets", SOROI_DOMAIN, landingShots);
    return { meta, links: [...links, { rel: "stylesheet", href: landingCss }] };
  },
  component: ProjectsPage,
});
