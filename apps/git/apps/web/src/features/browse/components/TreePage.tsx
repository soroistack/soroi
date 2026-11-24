import { useSuspenseQuery } from "@tanstack/react-query";
import { TreeView } from "~/features/browse/components/TreeView";
import { useRepoHeader } from "~/features/browse/use-repo-header";
import { useTRPC } from "~/platform/trpc-client";

// A folder at a ref. No segments means the root of the default branch.
export function TreePage({
  ns,
  name,
  segments,
}: {
  ns: string;
  name: string;
  segments: string[];
}) {
  const header = useRepoHeader(ns, name);
  const trpc = useTRPC();
  const { data } = useSuspenseQuery(
    trpc.browse.tree.queryOptions({ ns, name, segments }),
  );
  // The loader already followed a redirect, so this only happens while it runs.
  if (data.kind !== "tree") return null;
  return <TreeView repo={{ ...header, ref: data.ref }} {...data} />;
}
