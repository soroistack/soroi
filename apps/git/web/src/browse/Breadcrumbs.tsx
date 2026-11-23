import type { RepoContext } from "../app/types";
import { Link } from "../ui/Link";
import { treeUrl } from "./urls";

export function Breadcrumbs({ repo, path }: { repo: RepoContext; path: string }) {
  const parts = path ? path.split("/") : [];
  return (
    <div className="flex min-w-0 flex-wrap items-center gap-1 font-mono text-sm">
      <Link href={treeUrl(repo, repo.ref)} className="font-medium text-accent hover:underline">
        {repo.name}
      </Link>
      {parts.map((part, i) => {
        const last = i === parts.length - 1;
        return (
          <span key={i} className="flex items-center gap-1">
            <span className="text-faint">/</span>
            {last ? (
              <span className="font-medium">{part}</span>
            ) : (
              <Link href={treeUrl(repo, repo.ref, parts.slice(0, i + 1).join("/"))} className="text-accent hover:underline">
                {part}
              </Link>
            )}
          </span>
        );
      })}
    </div>
  );
}
