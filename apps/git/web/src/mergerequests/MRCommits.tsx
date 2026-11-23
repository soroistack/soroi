import type { PageOf } from "../app/types";
import { CommitRow } from "../browse/CommitRow";
import { EmptyState } from "../ui/EmptyState";

export function MRCommits({ page }: { page: PageOf<"mergeRequest"> }) {
  const { repo } = page;
  const commits = page.data.commits ?? [];
  if (commits.length === 0) return <EmptyState title="No commits" />;
  return (
    <ul className="divide-y divide-line overflow-hidden rounded-lg border border-line bg-panel">
      {commits.map((c) => (
        <CommitRow key={c.sha} repo={repo} commit={c} status={page.data.statuses?.[c.sha]} />
      ))}
    </ul>
  );
}
