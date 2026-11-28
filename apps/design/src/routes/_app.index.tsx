import { createFileRoute } from "@tanstack/react-router";
import { fontFamiliesOf, googleFontsHrefs } from "~/features/design/node-style";
import { ProjectList } from "~/features/projects/components/ProjectList";

export const Route = createFileRoute("/_app/")({
  loader: async ({ context }) => {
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
  head: ({ loaderData }) => ({
    meta: [{ title: "Projects · Soroi Design" }],
    links: googleFontsHrefs(loaderData?.fonts ?? []).map((href) => ({
      rel: "stylesheet",
      href,
    })),
  }),
  component: ProjectList,
});
