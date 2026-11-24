import type { RepoView } from "~/features/browse/browse";
import { useOpenPalette } from "~/features/palette/use-open-palette";
import { Icon } from "~/ui/Icon";

// The branch or tag the page shows. It opens the ⌘K palette's branch list, which keeps the file
// or folder, so switching branch stays on the same path.
export function RefSwitcher({ repo }: { repo: RepoView }) {
  const openPalette = useOpenPalette();
  const isTag =
    repo.tags.includes(repo.ref) && !repo.branches.includes(repo.ref);
  return (
    <button
      type="button"
      onClick={() => openPalette("refs")}
      title="Switch branch or tag"
      className="rounded-control border-line-strong bg-raised/70 hover:border-accent/50 hover:bg-raised flex h-8 max-w-56 shrink-0 cursor-pointer items-center gap-2 border pr-2 pl-2.5 transition-colors"
    >
      <Icon name={isTag ? "tag" : "branch"} className="text-accent size-3.5" />
      <span className="text-fg truncate font-mono text-xs">
        {repo.ref.length === 40 ? repo.ref.slice(0, 7) : repo.ref}
      </span>
      <Icon name="chevron" className="text-fg-subtle size-3.5 rotate-90" />
    </button>
  );
}
