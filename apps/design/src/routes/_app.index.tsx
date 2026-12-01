import { landingHead } from "@soroi/ui";
import { createFileRoute } from "@tanstack/react-router";
import { fontFamiliesOf, googleFontsHrefs } from "~/features/design/node-style";
import { landingShots } from "~/features/landing/landing-shots";
import { ProjectList } from "~/features/projects/components/ProjectList";
import { SOROI_DOMAIN } from "~/platform/suite-domain";

export const Route = createFileRoute("/_app/")({
  loader: async ({ context }) => {
    if (context.landing) return { fonts: [] };
    const projects = await context.queryClient.ensureQueryData(
      context.trpc.projects.list.queryOptions(),
    );
    const families = new Set(
      projects.flatMap((project) =>
        project.preview
          ? fontFamiliesOf(project.preview.nodes, project.preview.tokens)
          : [],
      ),
    );
    return { fonts: [...families] };
  },
  head: ({ loaderData, match }) =>
    match.context.landing
      ? landingHead("design", SOROI_DOMAIN, landingShots)
      : {
          meta: [{ title: "Projects · Soroi Design" }],
          links: googleFontsHrefs(loaderData?.fonts ?? []).map((href) => ({
            rel: "stylesheet",
            href,
          })),
        },
  component: ProjectList,
});
