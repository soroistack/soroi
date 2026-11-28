import type { RepoHeader } from "~/features/browse/browse";
import type {
  MrPageData,
  MrTab,
} from "~/features/merge-requests/merge-requests";
import { mrUrl } from "~/features/merge-requests/urls";
import { TabBar } from "~/ui/TabBar";

export function MrTabs({
  repo,
  data,
  tab,
}: {
  repo: RepoHeader;
  data: MrPageData;
  tab: MrTab;
}) {
  const n = data.mergeRequest.number;
  const tabs = [
    {
      id: "conversation",
      label: "Conversation",
      count: data.comments.length,
      href: mrUrl(repo, n),
    },
    {
      id: "commits",
      label: "Commits",
      count: data.commitCount,
      href: mrUrl(repo, n, "commits"),
    },
    {
      id: "changes",
      label: "Files changed",
      count: data.fileCount,
      href: mrUrl(repo, n, "changes"),
    },
  ];
  return (
    <TabBar
      className="mt-5"
      tabs={tabs.map((t) => ({
        label: t.label,
        count: t.count,
        href: t.href,
        active: tab === t.id,
      }))}
    />
  );
}
