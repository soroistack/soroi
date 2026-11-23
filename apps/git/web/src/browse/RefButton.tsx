import type { RepoContext } from "../app/types";
import { openPalette } from "../palette/store";
import { Icon } from "../ui/Icon";

export function RefButton({ repo }: { repo: RepoContext }) {
  const isTag = repo.tags.includes(repo.ref) && !repo.branches.includes(repo.ref);
  return (
    <button
      onClick={() => openPalette("refs")}
      className="flex h-8 max-w-56 shrink-0 cursor-pointer items-center gap-2 rounded-control border border-line-strong bg-raised/70 pr-2 pl-2.5 transition-colors hover:border-accent/50 hover:bg-raised"
      title="Switch branch or tag"
    >
      <Icon name={isTag ? "tag" : "branch"} className="size-3.5 text-accent" />
      <span className="truncate font-mono text-xs text-fg">{repo.ref.length === 40 ? repo.ref.slice(0, 7) : repo.ref}</span>
      <Icon name="chevron" className="size-3.5 rotate-90 text-fg-subtle" />
    </button>
  );
}
