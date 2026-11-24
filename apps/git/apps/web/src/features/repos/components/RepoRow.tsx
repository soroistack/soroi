import type { RepoSummary } from "~/features/repos/server/router";
import { VisibilityBadge } from "~/features/repos/components/VisibilityBadge";
import { Link } from "~/ui/Link";
import { RelativeTime } from "~/ui/RelativeTime";

export function RepoRow({
  repo,
  showNamespace,
}: {
  repo: RepoSummary;
  showNamespace: boolean;
}) {
  return (
    <li>
      <Link
        href={`/${repo.namespace}/${repo.name}`}
        className="group hover:bg-raised/50 focus:bg-raised/60 focus:shadow-row-focus flex items-center gap-4 px-4 py-3.5 transition-colors outline-none sm:px-5"
      >
        <div className="min-w-0 flex-1">
          <p className="flex items-center gap-2 text-sm">
            <span className="text-fg group-hover:text-accent truncate font-medium transition-colors">
              {showNamespace && (
                <span className="text-fg-muted font-normal">
                  {repo.namespace} /{" "}
                </span>
              )}
              {repo.name}
            </span>
            <VisibilityBadge isPrivate={repo.isPrivate} />
          </p>
          {repo.description && (
            <p className="text-fg-muted mt-1 truncate text-xs">
              {repo.description}
            </p>
          )}
        </div>
        <p className="text-fg-subtle hidden shrink-0 text-xs sm:block">
          {repo.pushedAt ? (
            <>
              Pushed <RelativeTime unix={repo.pushedAt} />
            </>
          ) : (
            <>
              Created <RelativeTime unix={repo.createdAt} />
            </>
          )}
        </p>
      </Link>
    </li>
  );
}
