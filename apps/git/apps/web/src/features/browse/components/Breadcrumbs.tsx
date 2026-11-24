import type { RepoView } from "~/features/browse/browse";
import { treeUrl } from "~/features/browse/urls";
import { Link } from "~/ui/Link";

export function Breadcrumbs({ repo, path }: { repo: RepoView; path: string }) {
  const parts = path ? path.split("/") : [];
  return (
    <div className="text-caption flex min-w-0 flex-wrap items-center gap-1 font-mono">
      <Link
        href={treeUrl(repo, repo.ref)}
        className="rounded-chip text-accent font-medium hover:underline"
      >
        {repo.name}
      </Link>
      {parts.map((part, i) => {
        const last = i === parts.length - 1;
        return (
          <span key={i} className="flex min-w-0 items-center gap-1">
            <span className="text-fg-subtle">/</span>
            {last ? (
              <span className="text-fg font-medium break-all">{part}</span>
            ) : (
              <Link
                href={treeUrl(repo, repo.ref, parts.slice(0, i + 1).join("/"))}
                className="rounded-chip text-accent hover:underline"
              >
                {part}
              </Link>
            )}
          </span>
        );
      })}
    </div>
  );
}
