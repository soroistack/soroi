import type { Ref, RepoHeader } from "~/features/browse/browse";
import { compareUrl, treeUrl } from "~/features/browse/urls";
import { newMrUrl } from "~/features/merge-requests/urls";
import { Badge } from "~/ui/Badge";
import { buttonClasses } from "~/ui/button-classes";
import { EmptyState } from "~/ui/EmptyState";
import { Icon } from "~/ui/Icon";
import { Link } from "~/ui/Link";
import { panel } from "~/ui/panel";
import { RelativeTime } from "~/ui/RelativeTime";

export function RefsList({
  repo,
  refs,
  kind,
}: {
  repo: RepoHeader;
  refs: Ref[];
  kind: "branches" | "tags";
}) {
  if (refs.length === 0)
    return (
      <EmptyState
        title={kind === "tags" ? "No tags yet" : "No branches yet"}
        icon={kind === "tags" ? "tag" : "branch"}
      />
    );
  return (
    <ul className={`${panel} divide-line divide-y overflow-hidden`}>
      {refs.map((r) => (
        <li key={r.name} className="flex items-center">
          <Link
            href={treeUrl(repo, r.name)}
            className="hover:bg-raised/50 focus:bg-raised/60 focus:shadow-row-focus flex min-w-0 flex-1 items-center gap-3 px-4 py-3 transition-colors outline-none sm:px-5"
          >
            <Icon
              name={kind === "tags" ? "tag" : "branch"}
              className="text-fg-subtle size-4"
            />
            <div className="min-w-0 flex-1">
              <p className="flex items-center gap-2 text-sm">
                <span className="text-fg truncate font-mono font-medium">
                  {r.name}
                </span>
                {r.isDefault && <Badge tone="accent">Default</Badge>}
              </p>
              <p className="text-fg-muted mt-0.5 truncate text-xs">
                {r.subject}
              </p>
            </div>
            <span className="text-fg-subtle hidden shrink-0 text-xs sm:inline">
              <RelativeTime unix={r.date} />
            </span>
          </Link>
          {!r.isDefault && (
            <Link
              href={compareUrl(repo, repo.defaultBranch, r.name)}
              className={`${buttonClasses("ghost", "sm")} mr-1`}
            >
              Compare
            </Link>
          )}
          {kind === "branches" &&
            !r.isDefault &&
            (repo.role === "write" || repo.role === "admin") &&
            !repo.isMirror && (
              <Link
                href={newMrUrl(repo, r.name, repo.defaultBranch)}
                className={`${buttonClasses("ghost", "sm")} mr-2 sm:mr-3`}
              >
                Merge request
              </Link>
            )}
        </li>
      ))}
    </ul>
  );
}
