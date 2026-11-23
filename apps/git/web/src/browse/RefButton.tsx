import type { RepoContext } from "../app/types";
import { openPalette } from "../palette/store";
import { Icon } from "../ui/Icon";
import { Kbd } from "../ui/Kbd";

export function RefButton({ repo }: { repo: RepoContext }) {
  const isTag = repo.tags.includes(repo.ref) && !repo.branches.includes(repo.ref);
  return (
    <button
      onClick={() => openPalette("refs")}
      className="flex h-8 max-w-56 items-center gap-1.5 rounded-md border border-line-strong bg-panel px-2.5 text-sm hover:bg-hover"
      title="Switch branch or tag (w)"
    >
      <Icon name={isTag ? "tag" : "branch"} className="size-3.5 text-muted" />
      <span className="truncate font-mono text-xs">{repo.ref.length === 40 ? repo.ref.slice(0, 7) : repo.ref}</span>
      <Kbd>w</Kbd>
    </button>
  );
}
