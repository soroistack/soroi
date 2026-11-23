import { useEffect, useRef, useState } from "react";
import { api } from "../app/api";
import type { Viewer } from "../app/types";
import { Avatar } from "../ui/Avatar";
import { Link } from "../ui/Link";

const item =
  "flex min-h-9 w-full cursor-pointer items-center rounded-chip px-2.5 text-sm text-fg-muted outline-none hover:bg-raised hover:text-fg focus-visible:bg-raised focus-visible:text-fg focus-visible:outline-none";
const separator = "mx-1 my-1 h-px bg-line";

export function AccountMenu({ viewer }: { viewer: Viewer }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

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

  const close = () => setOpen(false);
  return (
    <div ref={ref} className="relative">
      <button
        onClick={() => setOpen((o) => !o)}
        className={`grid size-9 cursor-pointer place-items-center rounded-full border bg-raised/60 font-mono text-xs text-fg-muted uppercase transition-colors hover:border-accent/50 hover:text-fg ${open ? "border-accent/60 text-fg" : "border-line-strong"}`}
        aria-label="Account menu"
        aria-expanded={open}
      >
        {viewer.username.charAt(0)}
      </button>
      {open && (
        <div className="absolute origin-top-right animate-pop-in right-0 mt-2 w-60 rounded-control border border-line-strong bg-surface p-1 shadow-menu" role="menu">
          <div className="flex items-center gap-2.5 px-2.5 py-2">
            <Avatar name={viewer.username} />
            <div className="min-w-0">
              <p className="truncate text-sm font-medium text-fg">{viewer.username}</p>
              <p className="text-xs text-fg-subtle">{viewer.isAdmin ? "Instance admin" : "Member"}</p>
            </div>
          </div>
          <div className={separator} />
          <Link href="/" className={item} onClick={close}>
            Your repositories
          </Link>
          <Link href={`/${viewer.username}`} className={item} onClick={close}>
            Your profile
          </Link>
          <Link href="/new" className={item} onClick={close}>
            New repository
          </Link>
          <Link href="/new/workspace" className={item} onClick={close}>
            New workspace
          </Link>
          <div className={separator} />
          <Link href="/settings/keys" className={item} onClick={close}>
            Settings
          </Link>
          <Link href="/settings/appearance" className={item} onClick={close}>
            Appearance
          </Link>
          <div className={separator} />
          <button
            className={item}
            onClick={async () => {
              await api("POST", "/api/logout");
              location.href = "/";
            }}
          >
            Log out
          </button>
        </div>
      )}
    </div>
  );
}
