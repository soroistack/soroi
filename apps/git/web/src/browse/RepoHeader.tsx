import type { RepoContext } from "../app/types";
import { VisibilityBadge } from "../repos/VisibilityBadge";
import { Link } from "../ui/Link";
import { CloneBox } from "./CloneBox";
import { MirrorNote } from "./MirrorNote";
import { repoBase } from "./urls";

export function RepoHeader({ repo }: { repo: RepoContext }) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-4">
      <div className="min-w-0">
        <h1 className="flex items-center gap-2 text-lg">
          <Link href={`/${repo.namespace}`} className="text-muted hover:text-fg">
            {repo.namespace}
          </Link>
          <span className="text-faint">/</span>
          <Link href={repoBase(repo)} className="font-semibold">
            {repo.name}
          </Link>
          <VisibilityBadge isPrivate={repo.isPrivate} />
        </h1>
        {repo.description && <p className="mt-1 text-sm text-muted">{repo.description}</p>}
        <MirrorNote repo={repo} />
      </div>
      <CloneBox repo={repo} />
    </div>
  );
}
