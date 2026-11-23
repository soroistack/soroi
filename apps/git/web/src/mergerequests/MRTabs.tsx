import type { PageOf } from "../app/types";
import { mrUrl } from "../browse/urls";
import { TabBar } from "../ui/TabBar";

export function MRTabs({ page }: { page: PageOf<"mergeRequest"> }) {
  const { repo } = page;
  const { tab, mergeRequest: mr, comments, commitCount, fileCount } = page.data;
  const tabs = [
    { id: "conversation", label: "Conversation", count: comments.length, href: mrUrl(repo, mr.number) },
    { id: "commits", label: "Commits", count: commitCount, href: mrUrl(repo, mr.number, "commits") },
    { id: "changes", label: "Files changed", count: fileCount, href: mrUrl(repo, mr.number, "changes") },
  ];
  return <TabBar className="mt-5" tabs={tabs.map((t) => ({ label: t.label, count: t.count, href: t.href, active: tab === t.id }))} />;
}
