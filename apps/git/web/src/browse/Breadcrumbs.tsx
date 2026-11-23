import type { RepoContext } from "../app/types";
import { Link } from "../ui/Link";
import { treeUrl } from "./urls";

export function Breadcrumbs({ repo, path }: { repo: RepoContext; path: string }) {
  const parts = path ? path.split("/") : [];
  return (
    <div className="flex min-w-0 flex-wrap items-center gap-1 font-mono text-caption">
      <Link href={treeUrl(repo, repo.ref)} className="rounded-chip font-medium text-accent hover:underline">
        {repo.name}
      </Link>
      {parts.map((part, i) => {
        const last = i === parts.length - 1;
        return (
          <span key={i} className="flex min-w-0 items-center gap-1">
            <span className="text-fg-subtle">/</span>
            {last ? (
              <span className="font-medium break-all text-fg">{part}</span>
            ) : (
              <Link href={treeUrl(repo, repo.ref, parts.slice(0, i + 1).join("/"))} className="rounded-chip text-accent hover:underline">
                {part}
              </Link>
            )}
          </span>
        );
      })}
    </div>
  );
}
