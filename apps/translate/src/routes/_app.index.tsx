import { landingHead } from "@soroi/ui";
import { createFileRoute } from "@tanstack/react-router";
import { landingShots } from "~/features/landing/landing-shots";
import { ProjectList } from "~/features/projects/components/ProjectList";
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
      ? landingHead("translate", SOROI_DOMAIN, landingShots)
      : { meta: [{ title: "Projects · Soroi Translate" }] },
  component: ProjectList,
});
