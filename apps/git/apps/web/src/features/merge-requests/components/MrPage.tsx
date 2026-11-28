import type { MrTab } from "~/features/merge-requests/merge-requests";
import { useSuspenseQuery } from "@tanstack/react-query";
import { useRepoHeader } from "~/features/browse/use-repo-header";
import { MrChanges } from "~/features/merge-requests/components/MrChanges";
import { MrCommits } from "~/features/merge-requests/components/MrCommits";
import { MrConversation } from "~/features/merge-requests/components/MrConversation";
import { MrHeader } from "~/features/merge-requests/components/MrHeader";
import { MrTabs } from "~/features/merge-requests/components/MrTabs";
import { useTRPC } from "~/platform/trpc-client";

interface Props {
  ns: string;
  name: string;
  number: number;
  tab: MrTab;
}

export function MrPage({ ns, name, number, tab }: Props) {
  const repo = useRepoHeader(ns, name);
  const trpc = useTRPC();
  const { data } = useSuspenseQuery(
    trpc.mergeRequests.page.queryOptions({ ns, name, number, tab }),
  );
  return (
    <div>
      <MrHeader repo={repo} mr={data.mergeRequest} />
      <MrTabs repo={repo} data={data} tab={tab} />
      <div className="mt-6">
        {tab === "conversation" && <MrConversation repo={repo} data={data} />}
        {tab === "commits" && <MrCommits repo={repo} data={data} />}
        {tab === "changes" && <MrChanges repo={repo} data={data} />}
      </div>
    </div>
  );
}
