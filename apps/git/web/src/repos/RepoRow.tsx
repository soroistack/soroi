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
        className="flex items-center gap-4 px-4 py-3 outline-none hover:bg-hover focus:bg-hover"
      >
        <div className="min-w-0 flex-1">
          <p className="flex items-center gap-2 text-sm">
            <span className="truncate font-medium">
              {showNamespace && <span className="text-muted">{repo.namespace} / </span>}
              {repo.name}
            </span>
            <VisibilityBadge isPrivate={repo.isPrivate} />
          </p>
          {repo.description && <p className="mt-0.5 truncate text-xs text-muted">{repo.description}</p>}
        </div>
        <p className="shrink-0 text-xs text-faint">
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
