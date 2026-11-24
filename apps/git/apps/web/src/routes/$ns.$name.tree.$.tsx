import { createFileRoute, redirect } from "@tanstack/react-router";
import { TreePage } from "~/features/browse/components/TreePage";
import { segmentsOf } from "~/features/browse/repo-section";
import { orNotFound } from "~/platform/not-found";

export const Route = createFileRoute("/$ns/$name/tree/$")({
  loader: async ({ context, params }) => {
    const input = {
      ns: params.ns,
      name: params.name,
      segments: segmentsOf(params._splat),
    };
    const tree = await orNotFound(
      context.queryClient.ensureQueryData(
        context.trpc.browse.tree.queryOptions(input),
      ),
    );
    if (tree.kind === "redirect") throw redirect({ href: tree.href });
    return { ref: tree.ref, path: tree.path };
  },
  component: RouteComponent,
});

function RouteComponent() {
  const params = Route.useParams();
  return (
    <TreePage
      ns={params.ns}
      name={params.name}
      segments={segmentsOf(params._splat)}
    />
  );
}
