import type { Repo } from "../app/types";
import { Link } from "../ui/Link";
import { RelativeTime } from "../ui/RelativeTime";
import { VisibilityBadge } from "./VisibilityBadge";

export function RepoRow({ repo, showNamespace }: { repo: Repo; showNamespace: boolean }) {
  return (
    <li>
      <Link
        navRow
        href={`/${repo.namespace}/${repo.name}`}
        className="group flex items-center gap-4 px-4 py-3.5 outline-none transition-colors hover:bg-raised/50 focus:bg-raised/60 focus:shadow-row-focus sm:px-5"
      >
        <div className="min-w-0 flex-1">
          <p className="flex items-center gap-2 text-sm">
            <span className="truncate font-medium text-fg transition-colors group-hover:text-accent">
              {showNamespace && <span className="font-normal text-fg-muted">{repo.namespace} / </span>}
              {repo.name}
            </span>
            <VisibilityBadge isPrivate={repo.isPrivate} />
          </p>
          {repo.description && <p className="mt-1 truncate text-xs text-fg-muted">{repo.description}</p>}
        </div>
        <p className="hidden shrink-0 text-xs text-fg-subtle sm:block">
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
