import type { SuiteAppId } from "@soroi/suite";
import { useCallback, useRef, useState } from "react";
import { ChevronDown } from "lucide-react";

import { cn } from "../class-names";
import { AppTile } from "./AppTile";
import { useAppList } from "./use-app-list";
import { useDismiss } from "./use-dismiss";

const DOTS = [4, 10, 16];

// Every Soroi app as a grid of tiles, next to the person, like the Google apps menu.
// With pinned apps, the others open under "More apps".
export function AppsMenu({
  current,
  domain,
  pinnedApps = [],
}: {
  current: SuiteAppId;
  domain: string;
  pinnedApps?: SuiteAppId[];
}) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const { links, folded, setExpanded } = useAppList(
    current,
    domain,
    pinnedApps,
  );
  const close = useCallback(() => {
    setOpen(false);
    setExpanded(false);
  }, [setExpanded]);

  useDismiss(open, root, close);

  return (
    <div ref={root} className="relative">
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label="Soroi apps"
        title="Soroi apps"
        onClick={() => (open ? close() : setOpen(true))}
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
          {folded ? (
            <button
              type="button"
              role="menuitem"
              onClick={() => setExpanded(true)}
              className="rounded-control text-fg-muted hover:bg-raised hover:text-fg focus-visible:bg-raised mt-1 flex w-full cursor-pointer items-center justify-center gap-1.5 py-2 text-sm transition-colors outline-none"
            >
              More apps
              <ChevronDown className="size-3.5" />
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
