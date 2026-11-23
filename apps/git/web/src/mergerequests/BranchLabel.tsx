import type { RepoContext } from "../app/types";
import { treeUrl } from "../browse/urls";
import { Link } from "../ui/Link";

export function BranchLabel({ repo, branch }: { repo: RepoContext; branch: string }) {
  return (
    <Link
      href={treeUrl(repo, branch)}
      className="inline-block h-6 max-w-full truncate rounded-chip border border-line bg-raised/60 px-1.5 align-middle font-mono text-xs leading-6 text-fg transition-colors hover:border-accent/50"
    >
      {branch}
    </Link>
  );
}
