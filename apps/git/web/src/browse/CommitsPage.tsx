import type { PageOf } from "../app/types";
import { buttonClasses } from "../ui/buttonClasses";
import { EmptyState } from "../ui/EmptyState";
import { Link } from "../ui/Link";
import { panel } from "../ui/panel";
import { graphUrl } from "../graph/urls";
import { ViewToggle } from "../graph/ViewToggle";
import { CommitRow } from "./CommitRow";
import { PathBar } from "./PathBar";
import { commitsUrl } from "./urls";

export function CommitsPage({ page }: { page: PageOf<"commits"> }) {
  const { repo } = page;
  const { path, commits, page: n, hasMore } = page.data;
  const url = (p: number) => `${commitsUrl(repo, repo.ref, path)}${p > 1 ? `?page=${p}` : ""}`;
  return (
    <div>
      <PathBar repo={repo} path={path} actions={<ViewToggle view="list" listHref={url(1)} graphHref={graphUrl(repo)} />} />
      {commits.length === 0 ? (
        <EmptyState title="No commits touch this path" icon="commit" />
      ) : (
        <ul className={`${panel} divide-y divide-line overflow-hidden`}>
          {commits.map((c) => (
            <CommitRow key={c.sha} repo={repo} commit={c} status={page.data.statuses[c.sha]} />
          ))}
        </ul>
      )}
      {(n > 1 || hasMore) && (
        <div className="mt-5 flex justify-center gap-2">
          {n > 1 && (
            <Link href={url(n - 1)} className={buttonClasses("secondary", "sm")}>
              Newer
            </Link>
          )}
          {hasMore && (
            <Link href={url(n + 1)} className={buttonClasses("secondary", "sm")}>
              Older
            </Link>
          )}
        </div>
      )}
    </div>
  );
}
