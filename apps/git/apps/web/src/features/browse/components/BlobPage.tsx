import { useSuspenseQuery } from "@tanstack/react-query";
import { BlobView } from "~/features/browse/components/BlobView";
import { useRepoHeader } from "~/features/browse/use-repo-header";
import { useTRPC } from "~/platform/trpc-client";

export function BlobPage({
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
    trpc.browse.blob.queryOptions({ ns, name, segments }),
  );
  if (data.kind !== "blob") return null;
  return (
    <BlobView
      repo={{ ...header, ref: data.ref }}
      path={data.path}
      blob={data.blob}
      lastCommit={data.lastCommit}
    />
  );
}
