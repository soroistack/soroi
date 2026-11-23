import { useEffect, useRef, useState } from "react";
import type { Page, Viewer } from "../app/types";
import { Avatar } from "../ui/Avatar";
import { Icon } from "../ui/Icon";
import { Link } from "../ui/Link";
import { currentWorkspace } from "./currentWorkspace";


const item = "flex h-9 items-center gap-2.5 rounded-chip px-2.5 text-sm text-fg hover:bg-raised focus:bg-raised focus:outline-none";

export function WorkspaceSwitcher({ page, viewer }: { page: Page; viewer: Viewer }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const slug = currentWorkspace(page, viewer);
  const current = viewer.workspaces.find((w) => w.slug === slug);
  const label = current ? (current.personal ? current.slug : current.name) : slug;

  // The menu closes on a click outside or on Escape. Both need listeners on the document.
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && setOpen(false);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div ref={ref} className="relative">
      <button
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-label="Switch workspace"
        className="flex h-9 max-w-48 cursor-pointer items-center gap-2 rounded-control border border-transparent px-2 text-sm text-fg transition-colors hover:border-line hover:bg-raised/50"
      >
        <Avatar name={slug} size="sm" />
        <span className="truncate font-medium">{label}</span>
        <Icon name="chevron" className="size-3.5 shrink-0 rotate-90 text-fg-subtle" />
      </button>
      {open && (
        <div className="absolute left-0 mt-2 w-64 origin-top-left animate-pop-in rounded-control border border-line-strong bg-surface p-1 shadow-menu" role="menu">
          <p className="px-2.5 pt-1.5 pb-1 text-caption text-fg-subtle">Workspaces</p>
          {viewer.workspaces.map((w) => (
            <Link key={w.slug} href={`/${w.slug}`} className={item} onClick={() => setOpen(false)}>
              <Avatar name={w.slug} size="sm" />
              <span className="min-w-0 flex-1">
                <span className="block truncate">{w.personal ? w.slug : w.name}</span>
                <span className="block text-2xs text-fg-subtle">{w.personal ? "Personal" : w.role === "owner" ? "Owner" : "Member"}</span>
              </span>
              {w.slug === slug && <Icon name="check" className="size-4 text-accent" />}
            </Link>
          ))}
          <div className="my-1 border-t border-line" />
          <Link href="/new/workspace" className={item} onClick={() => setOpen(false)}>
            <Icon name="plus" className="size-4 text-fg-muted" />
            New workspace
          </Link>
        </div>
      )}
    </div>
  );
}
