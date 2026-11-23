import type { PageOf } from "../app/types";
import { CommitRow } from "../browse/CommitRow";
import { EmptyState } from "../ui/EmptyState";
import { panel } from "../ui/panel";

export function MRCommits({ page }: { page: PageOf<"mergeRequest"> }) {
  const { repo } = page;
  const commits = page.data.commits ?? [];
  if (commits.length === 0) return <EmptyState title="No commits" icon="commit" />;
  return (
    <ul className={`${panel} divide-y divide-line overflow-hidden`}>
      {commits.map((c) => (
        <CommitRow key={c.sha} repo={repo} commit={c} status={page.data.statuses?.[c.sha]} />
      ))}
    </ul>
  );
}
