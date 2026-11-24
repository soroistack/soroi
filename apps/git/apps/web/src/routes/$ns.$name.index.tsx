import { createFileRoute, redirect } from "@tanstack/react-router";
import { EmptyRepoPage } from "~/features/browse/components/EmptyRepoPage";
import { TreePage } from "~/features/browse/components/TreePage";
import { useRepoHeader } from "~/features/browse/use-repo-header";
import { orNotFound } from "~/platform/not-found";

export const Route = createFileRoute("/$ns/$name/")({
  loader: async ({ context, params }) => {
    const { queryClient, trpc } = context;
    const repo = await orNotFound(
      queryClient.ensureQueryData(trpc.browse.repo.queryOptions(params)),
    );
    if (repo.empty) return { ref: repo.defaultBranch };
    const tree = await orNotFound(
      queryClient.ensureQueryData(
        trpc.browse.tree.queryOptions({ ...params, segments: [] }),
      ),
    );
    if (tree.kind === "redirect") throw redirect({ href: tree.href });
    return { ref: tree.ref };
  },
  component: RouteComponent,
});

function RouteComponent() {
  const { ns, name } = Route.useParams();
  const header = useRepoHeader(ns, name);
  if (header.empty)
    return <EmptyRepoPage repo={{ ...header, ref: header.defaultBranch }} />;
  return <TreePage ns={ns} name={name} segments={[]} />;
}
