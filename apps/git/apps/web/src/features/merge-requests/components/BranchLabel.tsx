import type { RepoHeader } from "~/features/browse/browse";
import { treeUrl } from "~/features/browse/urls";
import { Link } from "~/ui/Link";

export function BranchLabel({
  repo,
  branch,
}: {
  repo: RepoHeader;
  branch: string;
}) {
  return (
    <Link
      href={treeUrl(repo, branch)}
      className="rounded-chip border-line bg-raised/60 text-fg hover:border-accent/50 inline-block h-6 max-w-full truncate border px-1.5 align-middle font-mono text-xs leading-6 transition-colors"
    >
      {branch}
    </Link>
  );
}
