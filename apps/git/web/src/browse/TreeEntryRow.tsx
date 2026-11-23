import type { RepoContext, TreeEntry } from "../app/types";
import { Icon } from "../ui/Icon";
import { Link } from "../ui/Link";
import { formatBytes } from "../ui/time";
import { blobUrl, treeUrl } from "./urls";

const icons = { dir: "folder", file: "file", symlink: "link", submodule: "module" } as const;

export function TreeEntryRow({ repo, entry }: { repo: RepoContext; entry: TreeEntry }) {
  const href = entry.kind === "dir" ? treeUrl(repo, repo.ref, entry.path) : blobUrl(repo, repo.ref, entry.path);
  const content = (
    <>
      <Icon name={icons[entry.kind]} className={`size-4 ${entry.kind === "dir" ? "text-accent" : "text-fg-subtle"}`} />
      <span className={`min-w-0 flex-1 truncate ${entry.kind === "dir" ? "font-medium text-fg" : "text-fg"}`}>{entry.name}</span>
      {entry.kind === "file" && <span className="shrink-0 font-mono text-xs text-fg-subtle tabular-nums">{formatBytes(entry.size)}</span>}
    </>
  );
  const row = "flex h-10 items-center gap-3 px-4 text-sm outline-none transition-colors hover:bg-raised/50 focus:bg-raised/60 focus:shadow-row-focus sm:px-5";
  return (
    <li>
      {entry.kind === "submodule" ? (
        <div className={row}>{content}</div>
      ) : (
        <Link navRow href={href} className={row}>
          {content}
        </Link>
      )}
    </li>
  );
}
