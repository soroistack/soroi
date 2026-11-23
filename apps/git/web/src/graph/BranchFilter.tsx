import type { RepoContext } from "../app/types";
import { navigate } from "../app/router";
import { Icon } from "../ui/Icon";
import { graphUrl } from "./urls";

export function BranchFilter({ repo, branch }: { repo: RepoContext; branch: string }) {
  return (
    <label className="relative flex h-8 max-w-64 min-w-0 items-center rounded-control border border-line-strong bg-raised/70 transition-colors hover:border-accent/50 hover:bg-raised">
      <Icon name="branch" className="pointer-events-none absolute left-2.5 size-3.5 text-accent" />
      <select
        aria-label="Branch"
        value={branch}
        onChange={(e) => navigate(graphUrl(repo, e.target.value))}
        className="h-full min-w-0 cursor-pointer appearance-none truncate rounded-control bg-transparent pr-7 pl-8 font-mono text-xs text-fg"
      >
        <option value="">All branches</option>
        {repo.branches.map((b) => (
          <option key={b} value={b}>
            {b}
          </option>
        ))}
      </select>
      <Icon name="chevron" className="pointer-events-none absolute right-2 size-3.5 rotate-90 text-fg-subtle" />
    </label>
  );
}
