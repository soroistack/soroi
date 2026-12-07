import { useEffect, useRef, useState } from "react";
import { useActivateWorkspace } from "~/features/workspaces/use-activate-workspace";
import { useCurrentWorkspace } from "~/features/workspaces/use-current-workspace";
import { useWorkspaces } from "~/features/workspaces/use-workspaces";
import { workspaceLabel } from "~/features/workspaces/workspaces";
import { Avatar } from "~/ui/Avatar";
import { Icon } from "~/ui/Icon";
import { Link } from "~/ui/Link";

const item =
  "flex h-9 items-center gap-2.5 rounded-chip px-2.5 text-sm text-fg hover:bg-raised focus:bg-raised focus:outline-none";

export function WorkspaceSwitcher() {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const workspaces = useWorkspaces();
  const slug = useCurrentWorkspace();
  const activate = useActivateWorkspace();
  const current = workspaces.find((w) => w.slug === slug);
  const label = current ? workspaceLabel(current) : slug;

  // effect: the menu closes on a click outside or on Escape, which needs listeners on the document.
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (
        ref.current &&
        e.target instanceof Node &&
        !ref.current.contains(e.target)
      )
        setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const close = () => setOpen(false);
  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-label="Switch workspace"
        className="rounded-control text-fg hover:border-line hover:bg-raised/50 flex h-9 max-w-48 cursor-pointer items-center gap-2 border border-transparent px-2 text-sm transition-colors"
      >
        <Avatar name={slug} size="sm" />
        <span className="truncate font-medium">{label}</span>
        <Icon
          name="chevron"
          className="text-fg-subtle size-3.5 shrink-0 rotate-90"
        />
      </button>
      {open && (
        <div
          className="animate-pop-in rounded-control border-line-strong bg-surface shadow-menu absolute left-0 mt-2 w-64 origin-top-left border p-1"
          role="menu"
        >
          <p className="text-caption text-fg-subtle px-2.5 pt-1.5 pb-1">
            Workspaces
          </p>
          {workspaces.map((w) => (
            <Link
              key={w.slug}
              href={`/${w.slug}`}
              className={item}
              onClick={() => {
                activate(w);
                close();
              }}
            >
              <Avatar name={w.slug} size="sm" />
              <span className="min-w-0 flex-1">
                <span className="block truncate">{workspaceLabel(w)}</span>
                <span className="text-2xs text-fg-subtle block">
                  {w.personal
                    ? "Personal"
                    : w.role === "owner"
                      ? "Owner"
                      : "Member"}
                </span>
              </span>
              {w.slug === slug && (
                <Icon name="check" className="text-accent size-4" />
              )}
            </Link>
          ))}
          <div className="border-line my-1 border-t" />
          <Link href="/new/workspace" className={item} onClick={close}>
            <Icon name="plus" className="text-fg-muted size-4" />
            New workspace
          </Link>
        </div>
      )}
    </div>
  );
}
