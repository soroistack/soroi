import type { Ref, RepoContext } from "../app/types";
import { Icon } from "../ui/Icon";
import { Link } from "../ui/Link";
import { RelativeTime } from "../ui/RelativeTime";
import { newMrUrl } from "./urls";

export function RecentBranchBanner({ repo, branches }: { repo: RepoContext; branches: Ref[] }) {
  if (branches.length === 0) return null;
  return (
    <div className="mb-4 space-y-2">
      {branches.map((b) => (
        <div key={b.name} className="flex flex-wrap items-center gap-3 rounded-lg border border-accent/40 bg-accent-soft px-4 py-2.5 text-sm">
          <Icon name="branch" className="size-4 text-accent" />
          <span className="min-w-0 flex-1">
            <span className="font-mono text-xs font-medium">{b.name}</span> had a new commit <RelativeTime unix={b.date} />
          </span>
          <Link href={newMrUrl(repo, b.name, repo.defaultBranch)} className="flex h-8 items-center rounded-md bg-accent px-3 font-medium text-accent-fg hover:brightness-110">
            Open a merge request
          </Link>
        </div>
      ))}
    </div>
  );
}
