import type { Ref, RepoContext } from "../app/types";
import { buttonClasses } from "../ui/buttonClasses";
import { Icon } from "../ui/Icon";
import { Link } from "../ui/Link";
import { RelativeTime } from "../ui/RelativeTime";
import { newMrUrl } from "./urls";

export function RecentBranchBanner({ repo, branches }: { repo: RepoContext; branches: Ref[] }) {
  if (branches.length === 0) return null;
  return (
    <div className="mb-5 space-y-2">
      {branches.map((b) => (
        <div key={b.name} className="flex flex-wrap items-center gap-3 rounded-control border border-accent/35 bg-accent/8 py-2 pr-2 pl-4 text-sm">
          <Icon name="branch" className="size-4 text-accent" />
          <span className="min-w-0 flex-1 text-fg-muted">
            <span className="font-mono text-xs font-medium text-fg">{b.name}</span> had a new commit <RelativeTime unix={b.date} />
          </span>
          <Link href={newMrUrl(repo, b.name, repo.defaultBranch)} className={buttonClasses("primary", "sm")}>
            Open a merge request
          </Link>
        </div>
      ))}
    </div>
  );
}
