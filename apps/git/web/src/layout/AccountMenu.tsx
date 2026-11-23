import { useEffect, useRef, useState } from "react";
import { api } from "../app/api";
import type { Viewer } from "../app/types";
import { Avatar } from "../ui/Avatar";
import { Link } from "../ui/Link";

const item = "flex h-8 items-center rounded-md px-2.5 text-sm text-fg hover:bg-hover focus:bg-hover focus:outline-none";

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
        className="flex rounded-full ring-offset-2 ring-offset-bg hover:ring-2 hover:ring-line-strong"
        aria-label="Account menu"
        aria-expanded={open}
      >
        <Avatar name={viewer.username} />
      </button>
      {open && (
        <div className="absolute right-0 mt-2 w-56 rounded-lg border border-line bg-panel p-1 shadow-lg" role="menu">
          <div className="flex items-center gap-2.5 px-2.5 py-2">
            <Avatar name={viewer.username} size="sm" />
            <div className="min-w-0">
              <p className="truncate text-sm font-medium">{viewer.username}</p>
              {viewer.isAdmin && <p className="text-xs text-muted">Instance admin</p>}
            </div>
          </div>
          <div className="my-1 border-t border-line" />
          <Link href="/" className={item} onClick={close}>
            Your repositories
          </Link>
          <Link href={`/${viewer.username}`} className={item} onClick={close}>
            Your profile
          </Link>
          <Link href="/new" className={item} onClick={close}>
            New repository
          </Link>
          <Link href="/explore" className={item} onClick={close}>
            Explore
          </Link>
          <div className="my-1 border-t border-line" />
          <Link href="/settings/keys" className={item} onClick={close}>
            Settings
          </Link>
          <Link href="/settings/appearance" className={item} onClick={close}>
            Appearance
          </Link>
          <div className="my-1 border-t border-line" />
          <button
            className={`${item} w-full`}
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
