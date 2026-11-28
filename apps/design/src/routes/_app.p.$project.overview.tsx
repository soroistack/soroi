import { createFileRoute } from "@tanstack/react-router";
import { fontFamiliesOf, googleFontsHrefs } from "~/features/design/node-style";
import { OverviewPage } from "~/features/overview/components/OverviewPage";

export const Route = createFileRoute("/_app/p/$project/overview")({
  loader: async ({ context, params }) => {
    const [project, doc] = await Promise.all([
      context.queryClient.ensureQueryData(
        context.trpc.projects.get.queryOptions({ project: params.project }),
      ),
      context.queryClient.ensureQueryData(
        context.trpc.design.document.queryOptions({ project: params.project }),
      ),
    ]);
    return { name: project.name, fonts: fontFamiliesOf(doc.nodes, doc.tokens) };
  },
  head: ({ loaderData }) => ({
    meta: [{ title: `Overview · ${loaderData?.name ?? ""} · Soroi Design` }],
    links: googleFontsHrefs(loaderData?.fonts ?? []).map((href) => ({
      rel: "stylesheet",
      href,
    })),
  }),
  component: OverviewRoute,
});

function OverviewRoute() {
  const { project } = Route.useParams();
  return <OverviewPage slug={project} />;
}
