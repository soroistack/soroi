import type { RepoView, TreeEntry } from "~/features/browse/browse";
import { blobUrl, treeUrl } from "~/features/browse/urls";
import { formatBytes } from "~/ui/format-bytes";
import { Icon } from "~/ui/Icon";
import { Link } from "~/ui/Link";

const icons = {
  dir: "folder",
  file: "file",
  symlink: "link",
  submodule: "module",
} as const;

export function TreeEntryRow({
  repo,
  entry,
}: {
  repo: RepoView;
  entry: TreeEntry;
}) {
  const href =
    entry.kind === "dir"
      ? treeUrl(repo, repo.ref, entry.path)
      : blobUrl(repo, repo.ref, entry.path);
  const content = (
    <>
      <Icon
        name={icons[entry.kind]}
        className={`size-4 ${entry.kind === "dir" ? "text-accent" : "text-fg-subtle"}`}
      />
      <span
        className={`min-w-0 flex-1 truncate ${entry.kind === "dir" ? "text-fg font-medium" : "text-fg"}`}
      >
        {entry.name}
      </span>
      {entry.kind === "file" && (
        <span className="text-fg-subtle shrink-0 font-mono text-xs tabular-nums">
          {formatBytes(entry.size)}
        </span>
      )}
    </>
  );
  const row =
    "flex h-10 items-center gap-3 px-4 text-sm outline-none transition-colors hover:bg-raised/50 focus:bg-raised/60 focus:shadow-row-focus sm:px-5";
  return (
    <li>
      {entry.kind === "submodule" ? (
        <div className={row}>{content}</div>
      ) : (
        <Link href={href} className={row}>
          {content}
        </Link>
      )}
    </li>
  );
}
