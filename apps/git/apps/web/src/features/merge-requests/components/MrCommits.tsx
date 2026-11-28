import type { RepoHeader } from "~/features/browse/browse";
import type { MrPageData } from "~/features/merge-requests/merge-requests";
import { CommitRow } from "~/features/browse/components/CommitRow";
import { EmptyState } from "~/ui/EmptyState";
import { panel } from "~/ui/panel";

export function MrCommits({
  repo,
  data,
}: {
  repo: RepoHeader;
  data: MrPageData;
}) {
  if (data.commits.length === 0)
    return <EmptyState title="No commits" icon="commit" />;
  return (
    <ul className={`${panel} divide-line divide-y overflow-hidden`}>
      {data.commits.map((c) => (
        <CommitRow
          key={c.sha}
          repo={repo}
          commit={c}
          status={data.statuses[c.sha]}
        />
      ))}
    </ul>
  );
}
