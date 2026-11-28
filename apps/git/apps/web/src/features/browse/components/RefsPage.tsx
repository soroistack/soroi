import { useSuspenseQuery } from "@tanstack/react-query";
import { RefsList } from "~/features/browse/components/RefsList";
import { useRepoHeader } from "~/features/browse/use-repo-header";
import { useTRPC } from "~/platform/trpc-client";

export function RefsPage({
  ns,
  name,
  kind,
}: {
  ns: string;
  name: string;
  kind: "branches" | "tags";
}) {
  const header = useRepoHeader(ns, name);
  const trpc = useTRPC();
  const options =
    kind === "tags"
      ? trpc.browse.tags.queryOptions({ ns, name })
      : trpc.browse.branches.queryOptions({ ns, name });
  const { data } = useSuspenseQuery(options);
  return <RefsList repo={header} refs={data} kind={kind} />;
}
