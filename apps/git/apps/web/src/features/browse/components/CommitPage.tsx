import { useSuspenseQuery } from "@tanstack/react-query";
import { CommitView } from "~/features/browse/components/CommitView";
import { useRepoHeader } from "~/features/browse/use-repo-header";
import { useTRPC } from "~/platform/trpc-client";

export function CommitPage({
  ns,
  name,
  sha,
}: {
  ns: string;
  name: string;
  sha: string;
}) {
  const header = useRepoHeader(ns, name);
  const trpc = useTRPC();
  const { data } = useSuspenseQuery(
    trpc.browse.commit.queryOptions({ ns, name, sha }),
  );
  return <CommitView repo={header} {...data} />;
}
