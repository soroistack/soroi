import { landingHead } from "@soroi/ui";
import { createFileRoute } from "@tanstack/react-router";
import { landingShots } from "~/features/landing/landing-shots";
import { ProjectList } from "~/features/projects/components/ProjectList";
import { SOROI_DOMAIN } from "~/platform/suite-domain";

export const Route = createFileRoute("/_app/")({
  loader: ({ context }) =>
    !context.viewer
      ? undefined
      : context.queryClient.ensureQueryData(
          context.trpc.projects.list.queryOptions(),
        ),
  head: ({ match }) =>
    match.context.viewer
      ? { meta: [{ title: "Projects · Soroi Errors" }] }
      : landingHead("errors", SOROI_DOMAIN, landingShots),
  component: ProjectList,
});
