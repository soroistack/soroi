import type { ReactNode } from "react";
import { useEffect, useRef, useState } from "react";
import { cn } from "@soroi/ui";

// A button that opens a small panel under it. A click outside or Escape closes it.
export function Popover({
  label,
  trigger,
  disabled,
  align = "start",
  triggerClassName,
  children,
}: {
  label: string;
  trigger: ReactNode;
  disabled?: boolean;
  align?: "start" | "end";
  triggerClassName?: string;
  children: (close: () => void) => ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);

  // Closing on an outside click needs a document listener while the panel is open.
  useEffect(() => {
    if (!open) return;
    function onPointer(event: PointerEvent) {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    }
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div ref={root} className="relative">
      <button
        type="button"
        aria-label={label}
        title={label}
        aria-haspopup="menu"
        aria-expanded={open}
        disabled={disabled}
        // Keeps the text selection in the editor.
        onMouseDown={(event) => event.preventDefault()}
        onClick={() => setOpen((value) => !value)}
        className={cn(
          "rounded-chip text-fg-muted hover:not-disabled:bg-raised hover:not-disabled:text-fg flex h-8 cursor-pointer items-center gap-1 px-1.5 transition-colors disabled:cursor-not-allowed disabled:opacity-40 [&_svg]:size-4",
          open && "bg-raised text-fg",
          triggerClassName,
        )}
      >
        {trigger}
      </button>
      {open ? (
        <div
          role="menu"
          className={cn(
            "rounded-control border-line bg-surface shadow-menu absolute top-full z-30 mt-1 min-w-44 border p-1.5",
            align === "end" ? "right-0" : "left-0",
          )}
        >
          {children(() => setOpen(false))}
        </div>
      ) : null}
    </div>
  );
}
