import type { Viewer } from "~/features/accounts/accounts";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "@tanstack/react-router";
import { logOut } from "~/features/accounts/auth-actions";
import { Link } from "~/ui/Link";

const item =
  "flex min-h-9 w-full cursor-pointer items-center rounded-chip px-2.5 text-sm text-fg-muted outline-none hover:bg-raised hover:text-fg focus-visible:bg-raised focus-visible:text-fg focus-visible:outline-none";

export function AccountMenu({ viewer }: { viewer: Viewer }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const router = useRouter();

  // effect: the menu closes on a click outside or on Escape, which needs listeners on the document.
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (
        ref.current &&
        e.target instanceof Node &&
        !ref.current.contains(e.target)
      ) {
        setOpen(false);
      }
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
        className={`bg-raised/60 text-fg-muted hover:border-accent/50 hover:text-fg grid size-9 cursor-pointer place-items-center rounded-full border font-mono text-xs uppercase transition-colors ${open ? "border-accent/60 text-fg" : "border-line-strong"}`}
        aria-label="Account menu"
        aria-expanded={open}
      >
        {viewer.email.charAt(0)}
      </button>
      {open && (
        <div
          className="animate-pop-in rounded-control border-line-strong bg-surface shadow-menu absolute right-0 mt-2 w-60 origin-top-right border p-1"
          role="menu"
        >
          <p className="text-fg-subtle truncate px-2.5 py-2 text-sm">
            {viewer.email}
          </p>
          <div className="bg-line mx-1 my-1 h-px" />
          <Link href="/" className={item} onClick={close}>
            All apps
          </Link>
          <Link href="/sites/new" className={item} onClick={close}>
            Add app
          </Link>
          <Link href="/settings" className={item} onClick={close}>
            Settings
          </Link>
          <div className="bg-line mx-1 my-1 h-px" />
          <button
            type="button"
            className={item}
            onClick={async () => {
              await logOut();
              close();
              await router.invalidate();
              await router.navigate({ to: "/login" });
            }}
          >
            Log out
          </button>
        </div>
      )}
    </div>
  );
}
