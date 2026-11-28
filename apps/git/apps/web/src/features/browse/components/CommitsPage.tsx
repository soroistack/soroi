import { useSuspenseQuery } from "@tanstack/react-query";
import { CommitsView } from "~/features/browse/components/CommitsView";
import { useRepoHeader } from "~/features/browse/use-repo-header";
import { useTRPC } from "~/platform/trpc-client";

interface Props {
  ns: string;
  name: string;
  segments: string[];
  page: number;
}

export function CommitsPage({ ns, name, segments, page }: Props) {
  const header = useRepoHeader(ns, name);
  const trpc = useTRPC();
  const { data } = useSuspenseQuery(
    trpc.browse.commits.queryOptions({ ns, name, segments, page }),
  );
  return <CommitsView repo={{ ...header, ref: data.ref }} {...data} />;
}
