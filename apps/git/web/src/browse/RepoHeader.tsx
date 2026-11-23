import type { RepoContext } from "../app/types";
import { VisibilityBadge } from "../repos/VisibilityBadge";
import { Link } from "../ui/Link";
import { CloneBox } from "./CloneBox";
import { MirrorNote } from "./MirrorNote";
import { repoBase } from "./urls";

export function RepoHeader({ repo }: { repo: RepoContext }) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-4">
      <div className="flex min-w-0 flex-col gap-2">
        <h1 className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 font-display text-2xl tracking-tight sm:text-title">
          <Link href={`/${repo.namespace}`} className="rounded-chip text-fg-muted transition-colors hover:text-fg">
            {repo.namespace}
          </Link>
          <span className="text-fg-subtle">/</span>
          <Link href={repoBase(repo)} className="min-w-0 rounded-chip font-medium break-all text-fg">
            {repo.name}
          </Link>
          <span className="ml-1 font-sans">
            <VisibilityBadge isPrivate={repo.isPrivate} />
          </span>
        </h1>
        {repo.description && <p className="max-w-prose text-fg-muted">{repo.description}</p>}
        <MirrorNote repo={repo} />
      </div>
      <CloneBox repo={repo} />
    </div>
  );
}
