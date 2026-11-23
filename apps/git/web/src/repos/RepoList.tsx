import type { Repo } from "../app/types";
import { panel } from "../ui/panel";
import { RepoRow } from "./RepoRow";

export function RepoList({ repos, showNamespace = true }: { repos: Repo[]; showNamespace?: boolean }) {
  return (
    <ul className={`${panel} divide-y divide-line overflow-hidden`}>
      {repos.map((r) => (
        <RepoRow key={r.id} repo={r} showNamespace={showNamespace} />
      ))}
    </ul>
  );
}
