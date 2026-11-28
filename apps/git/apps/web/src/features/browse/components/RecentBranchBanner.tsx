import type { Ref, RepoView } from "~/features/browse/browse";
import { mrNoun } from "~/features/linked/linked";
import { newMrUrl } from "~/features/merge-requests/urls";
import { buttonClasses } from "~/ui/button-classes";
import { Icon } from "~/ui/Icon";
import { Link } from "~/ui/Link";
import { RelativeTime } from "~/ui/RelativeTime";

export function RecentBranchBanner({
  repo,
  branches,
}: {
  repo: RepoView;
  branches: Ref[];
}) {
  if (branches.length === 0) return null;
  return (
    <div className="mb-5 space-y-2">
      {branches.map((b) => (
        <div
          key={b.name}
          className="rounded-control border-accent/35 bg-accent/8 flex flex-wrap items-center gap-3 border py-2 pr-2 pl-4 text-sm"
        >
          <Icon name="branch" className="text-accent size-4" />
          <span className="text-fg-muted min-w-0 flex-1">
            <span className="text-fg font-mono text-xs font-medium">
              {b.name}
            </span>{" "}
            had a new commit <RelativeTime unix={b.date} />
          </span>
          <Link
            href={newMrUrl(repo, b.name, repo.defaultBranch)}
            className={buttonClasses("primary", "sm")}
          >
            Open a {mrNoun(repo.linked?.provider ?? null)}
          </Link>
        </div>
      ))}
    </div>
  );
}
