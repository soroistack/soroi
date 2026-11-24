import type { RepoSummary } from "~/features/repos/server/router";
import { RepoRow } from "~/features/repos/components/RepoRow";
import { panel } from "~/ui/panel";

export function RepoList({
  repos,
  showNamespace = true,
}: {
  repos: RepoSummary[];
  showNamespace?: boolean;
}) {
  return (
    <ul className={`${panel} divide-line divide-y overflow-hidden`}>
      {repos.map((r) => (
        <RepoRow key={r.id} repo={r} showNamespace={showNamespace} />
      ))}
    </ul>
  );
}
