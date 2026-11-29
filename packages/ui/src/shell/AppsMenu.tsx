import type { SuiteAppId } from "@soroi/suite";
import { useEffect, useRef, useState } from "react";
import { suiteLinks } from "@soroi/suite";

import { cn } from "../class-names";
import { AppTile } from "./AppTile";

const DOTS = [4, 10, 16];

// Every Soroi app as a grid of tiles, next to the person, like the Google apps menu.
export function AppsMenu({
  current,
  domain,
}: {
  current: SuiteAppId;
  domain: string;
}) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const links = suiteLinks(current, domain);

  // effect: a click outside or Escape closes the menu, which needs listeners on the document.
  useEffect(() => {
    if (!open) return;
    const onDown = (event: MouseEvent) => {
      if (event.target instanceof Node && !root.current?.contains(event.target))
        setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div ref={root} className="relative">
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label="Soroi apps"
        title="Soroi apps"
        onClick={() => setOpen((value) => !value)}
        className={cn(
          "rounded-chip text-fg-subtle hover:bg-raised hover:text-fg grid size-8 cursor-pointer place-items-center",
          open && "bg-raised text-fg",
        )}
      >
        <svg viewBox="0 0 20 20" aria-hidden className="size-4">
          {DOTS.flatMap((y) =>
            DOTS.map((x) => (
              <circle
                key={`${x}-${y}`}
                cx={x}
                cy={y}
                r="1.9"
                fill="currentColor"
              />
            )),
          )}
        </svg>
      </button>
      {open ? (
        <div
          className="border-line-strong bg-surface shadow-menu animate-pop-in rounded-panel absolute top-full right-0 z-50 mt-1.5 w-80 origin-top-right border p-2"
          role="menu"
          aria-label="Soroi apps"
        >
          <ul role="none" className="grid grid-cols-3 gap-1">
            {links.map((link) => (
              <AppTile key={link.id} link={link} />
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}
