import type {
  Commit,
  Readme,
  Ref,
  RepoView,
  TreeEntry,
} from "~/features/browse/browse";
import { LastCommitBar } from "~/features/browse/components/LastCommitBar";
import { PathBar } from "~/features/browse/components/PathBar";
import { ReadmeView } from "~/features/browse/components/ReadmeView";
import { RecentBranchBanner } from "~/features/browse/components/RecentBranchBanner";
import { TreeEntryRow } from "~/features/browse/components/TreeEntryRow";
import { treeUrl } from "~/features/browse/urls";
import { Icon } from "~/ui/Icon";
import { Link } from "~/ui/Link";
import { panel } from "~/ui/panel";

interface Props {
  repo: RepoView;
  path: string;
  entries: TreeEntry[];
  lastCommit: Commit | null;
  readme: Readme | null;
  commitCount: number;
  recentBranches: Ref[];
}

export function TreeView({
  repo,
  path,
  entries,
  lastCommit,
  readme,
  commitCount,
  recentBranches,
}: Props) {
  const parent = path.includes("/") ? path.slice(0, path.lastIndexOf("/")) : "";
  return (
    <div>
      <RecentBranchBanner repo={repo} branches={recentBranches} />
      <PathBar repo={repo} path={path} />
      <div className={`${panel} overflow-hidden`}>
        {lastCommit && (
          <LastCommitBar
            repo={repo}
            commit={lastCommit}
            path={path}
            commitCount={path ? undefined : commitCount}
          />
        )}
        <ul className="divide-line divide-y">
          {path && (
            <li>
              <Link
                href={treeUrl(repo, repo.ref, parent)}
                className="text-caption text-fg-muted hover:bg-raised/50 focus:bg-raised/60 focus:shadow-row-focus flex h-10 items-center gap-3 px-4 font-mono outline-none sm:px-5"
              >
                <Icon name="folder" className="text-fg-subtle size-4" />
                ..
              </Link>
            </li>
          )}
          {entries.map((e) => (
            <TreeEntryRow key={e.path} repo={repo} entry={e} />
          ))}
        </ul>
      </div>
      {readme && <ReadmeView readme={readme} />}
    </div>
  );
}
