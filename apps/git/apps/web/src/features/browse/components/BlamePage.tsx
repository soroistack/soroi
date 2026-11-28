import { useSuspenseQuery } from "@tanstack/react-query";
import { BlameView } from "~/features/browse/components/BlameView";
import { useRepoHeader } from "~/features/browse/use-repo-header";
import { useTRPC } from "~/platform/trpc-client";

export function BlamePage({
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
    trpc.browse.blame.queryOptions({ ns, name, segments }),
  );
  return (
    <BlameView
      repo={{ ...header, ref: data.ref }}
      path={data.path}
      chunks={data.chunks}
    />
  );
}
