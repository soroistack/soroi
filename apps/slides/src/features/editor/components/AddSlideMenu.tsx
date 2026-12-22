import type { SlideKind } from "~/features/decks/deck";
import { useState } from "react";
import { Button } from "@soroi/ui";
import { Plus } from "lucide-react";
import { SLIDE_KINDS } from "~/features/decks/deck";

/** "New slide" opens the list of slide kinds. The new slide goes after the current one. */
export function AddSlideMenu({ onAdd }: { onAdd: (kind: SlideKind) => void }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="relative">
      <Button
        variant="secondary"
        size="sm"
        className="w-full"
        onClick={() => setOpen(!open)}
        aria-expanded={open}
      >
        <Plus />
        New slide
      </Button>
      {open ? (
        <div
          className="bg-raised rounded-panel shadow-menu absolute bottom-full left-0 z-20 mb-1 grid w-full grid-cols-1 p-1"
          onKeyDown={(event) => {
            if (event.key === "Escape") setOpen(false);
          }}
        >
          {SLIDE_KINDS.map(({ kind, label }) => (
            <button
              key={kind}
              type="button"
              autoFocus={kind === "point"}
              onClick={() => {
                setOpen(false);
                onAdd(kind);
              }}
              className="rounded-chip hover:bg-surface focus-visible:bg-surface px-2.5 py-1.5 text-left text-sm transition-colors outline-none"
            >
              {label}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
