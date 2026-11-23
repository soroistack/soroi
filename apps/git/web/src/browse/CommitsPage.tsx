import type { PageOf } from "../app/types";
import { EmptyState } from "../ui/EmptyState";
import { Link } from "../ui/Link";
import { CommitRow } from "./CommitRow";
import { PathBar } from "./PathBar";
import { commitsUrl } from "./urls";

export function CommitsPage({ page }: { page: PageOf<"commits"> }) {
  const { repo } = page;
  const { path, commits, page: n, hasMore } = page.data;
  const url = (p: number) => `${commitsUrl(repo, repo.ref, path)}${p > 1 ? `?page=${p}` : ""}`;
  return (
    <div>
      <PathBar repo={repo} path={path} />
      {commits.length === 0 ? (
        <EmptyState title="No commits touch this path" />
      ) : (
        <ul className="divide-y divide-line overflow-hidden rounded-lg border border-line bg-panel">
          {commits.map((c) => (
            <CommitRow key={c.sha} repo={repo} commit={c} status={page.data.statuses[c.sha]} />
          ))}
        </ul>
      )}
      {(n > 1 || hasMore) && (
        <div className="mt-4 flex justify-center gap-2">
          {n > 1 && (
            <Link href={url(n - 1)} className="flex h-8 items-center rounded-md border border-line-strong bg-panel px-3 text-sm hover:bg-hover">
              Newer
            </Link>
          )}
          {hasMore && (
            <Link href={url(n + 1)} className="flex h-8 items-center rounded-md border border-line-strong bg-panel px-3 text-sm hover:bg-hover">
              Older
            </Link>
          )}
        </div>
      )}
    </div>
  );
}
