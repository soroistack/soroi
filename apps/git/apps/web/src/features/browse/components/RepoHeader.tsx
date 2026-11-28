import type { RepoHeader as RepoHeaderData } from "~/features/browse/browse";
import { CloneBox } from "~/features/browse/components/CloneBox";
import { repoBase } from "~/features/browse/urls";
import { LinkedNote } from "~/features/linked/components/LinkedNote";
import { MirrorNote } from "~/features/mirrors/components/MirrorNote";
import { VisibilityBadge } from "~/features/repos/components/VisibilityBadge";
import { Link } from "~/ui/Link";

export function RepoHeader({ repo }: { repo: RepoHeaderData }) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-4">
      <div className="flex min-w-0 flex-col gap-2">
        <h1 className="font-display sm:text-title flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-2xl tracking-tight">
          <span className="text-fg-muted">{repo.namespace}</span>
          <span className="text-fg-subtle">/</span>
          <Link
            href={repoBase(repo)}
            className="rounded-chip text-fg min-w-0 font-medium break-all"
          >
            {repo.name}
          </Link>
          <span className="ml-1 font-sans">
            <VisibilityBadge isPrivate={repo.isPrivate} />
          </span>
        </h1>
        {repo.description && (
          <p className="text-fg-muted max-w-prose">{repo.description}</p>
        )}
        <MirrorNote repo={repo} />
        <LinkedNote repo={repo} />
      </div>
      <CloneBox repo={repo} />
    </div>
  );
}
