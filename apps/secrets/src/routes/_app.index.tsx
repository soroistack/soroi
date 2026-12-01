import { landingHead } from "@soroi/ui";
import { createFileRoute } from "@tanstack/react-router";
import { landingShots } from "~/features/landing/landing-shots";
import { ProjectsPage } from "~/features/projects/components/ProjectsPage";
import { SOROI_DOMAIN } from "~/platform/suite-domain";

export const Route = createFileRoute("/_app/")({
  loader: ({ context }) =>
    context.landing
      ? undefined
      : context.queryClient.ensureQueryData(
          context.trpc.projects.list.queryOptions(),
        ),
  head: ({ match }) =>
    match.context.landing
      ? landingHead("secrets", SOROI_DOMAIN, landingShots)
      : { meta: [{ title: "Projects · Soroi Secrets" }] },
  component: ProjectsPage,
});
