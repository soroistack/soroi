import { panel } from "../ui/panel";
import type { PageOf } from "../app/types";
import { Icon } from "../ui/Icon";
import { Link } from "../ui/Link";
import { LastCommitBar } from "./LastCommitBar";
import { PathBar } from "./PathBar";
import { RecentBranchBanner } from "./RecentBranchBanner";
import { ReadmeView } from "./ReadmeView";
import { TreeEntryRow } from "./TreeEntryRow";
import { treeUrl } from "./urls";

export function TreePage({ page }: { page: PageOf<"tree"> }) {
  const { repo } = page;
  const { path, entries, lastCommit, readme, commitCount } = page.data;
  const parent = path.includes("/") ? path.slice(0, path.lastIndexOf("/")) : "";
  return (
    <div>
      <RecentBranchBanner repo={repo} branches={page.data.recentBranches ?? []} />
      <PathBar repo={repo} path={path} />
      <div className={`${panel} overflow-hidden`}>
        {lastCommit && <LastCommitBar repo={repo} commit={lastCommit} path={path} commitCount={commitCount} />}
        <ul className="divide-y divide-line">
          {path && (
            <li>
              <Link
                navRow
                href={treeUrl(repo, repo.ref, parent)}
                className="flex h-10 items-center gap-3 px-4 font-mono text-caption text-fg-muted outline-none hover:bg-raised/50 focus:bg-raised/60 focus:shadow-row-focus sm:px-5"
              >
                <Icon name="folder" className="size-4 text-fg-subtle" />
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
