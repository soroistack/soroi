import type { Repo } from "../app/types";
import { RepoRow } from "./RepoRow";

export function RepoList({ repos, showNamespace = true }: { repos: Repo[]; showNamespace?: boolean }) {
  return (
    <ul className="divide-y divide-line overflow-hidden rounded-lg border border-line bg-panel">
      {repos.map((r) => (
        <RepoRow key={r.id} repo={r} showNamespace={showNamespace} />
      ))}
    </ul>
  );
}
