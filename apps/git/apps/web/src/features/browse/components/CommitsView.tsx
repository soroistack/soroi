import type { Commit, RepoView } from "~/features/browse/browse";
import { CommitRow } from "~/features/browse/components/CommitRow";
import { PathBar } from "~/features/browse/components/PathBar";
import { ViewToggle } from "~/features/browse/components/ViewToggle";
import { graphUrl } from "~/features/browse/graph";
import { commitsUrl } from "~/features/browse/urls";
import { buttonClasses } from "~/ui/button-classes";
import { EmptyState } from "~/ui/EmptyState";
import { Link } from "~/ui/Link";
import { panel } from "~/ui/panel";

interface Props {
  repo: RepoView;
  path: string;
  commits: Commit[];
  page: number;
  hasMore: boolean;
  statuses: Record<string, string>;
}

export function CommitsView({
  repo,
  path,
  commits,
  page,
  hasMore,
  statuses,
}: Props) {
  const url = (p: number) =>
    `${commitsUrl(repo, repo.ref, path)}${p > 1 ? `?page=${p}` : ""}`;
  return (
    <div>
      <PathBar
        repo={repo}
        path={path}
        actions={
          <ViewToggle
            view="list"
            listHref={url(1)}
            graphHref={graphUrl(repo)}
          />
        }
      />
      {commits.length === 0 ? (
        <EmptyState title="No commits touch this path" icon="commit" />
      ) : (
        <ul className={`${panel} divide-line divide-y overflow-hidden`}>
          {commits.map((c) => (
            <CommitRow
              key={c.sha}
              repo={repo}
              commit={c}
              status={statuses[c.sha]}
            />
          ))}
        </ul>
      )}
      {(page > 1 || hasMore) && (
        <div className="mt-5 flex justify-center gap-2">
          {page > 1 && (
            <Link
              href={url(page - 1)}
              className={buttonClasses("secondary", "sm")}
            >
              Newer
            </Link>
          )}
          {hasMore && (
            <Link
              href={url(page + 1)}
              className={buttonClasses("secondary", "sm")}
            >
              Older
            </Link>
          )}
        </div>
      )}
    </div>
  );
}
