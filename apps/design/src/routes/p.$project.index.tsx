import { useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";
import { requireUser } from "~/features/accounts/session-guards";
import { fontFamiliesOf, googleFontsHrefs } from "~/features/design/node-style";
import { EditorPage } from "~/features/editor/components/EditorPage";
import { useTRPC } from "~/platform/trpc-client";

export const Route = createFileRoute("/p/$project/")({
  validateSearch: z.object({ node: z.string().optional() }),
  beforeLoad: ({ location }) =>
    requireUser({ data: { redirect: location.href } }),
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
    meta: [{ title: `${loaderData?.name ?? "Design"} · Soroi Design` }],
    links: googleFontsHrefs(loaderData?.fonts ?? []).map((href) => ({
      rel: "stylesheet",
      href,
    })),
  }),
  component: EditorRoute,
});

function EditorRoute() {
  const { project } = Route.useParams();
  const { node } = Route.useSearch();
  const trpc = useTRPC();
  const { data: info } = useSuspenseQuery(
    trpc.projects.get.queryOptions({ project }),
  );
  // The editor store owns the document after the first render; later query data is not used.
  const { data: doc } = useSuspenseQuery(
    trpc.design.document.queryOptions({ project }),
  );
  return (
    <EditorPage
      key={project}
      slug={project}
      name={info.name}
      doc={doc}
      nodeId={node}
    />
  );
}
