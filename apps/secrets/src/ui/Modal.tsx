import type { ReactNode } from "react";
import { X } from "lucide-react";
import { createPortal } from "react-dom";

// Rendered only while open, so it needs no effect. Escape and a click on the scrim close it.
// A portal to <body>: a parent with backdrop-filter (the blurred header) would clip a fixed overlay.
export function Modal({
  title,
  onClose,
  children,
  wide = false,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
  wide?: boolean;
}) {
  return createPortal(
    <div
      className="bg-scrim fixed inset-0 z-50 flex items-start justify-center overflow-y-auto px-4 py-16 backdrop-blur-sm"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
      onKeyDown={(event) => {
        if (event.key === "Escape") onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={`rounded-panel border-line-strong bg-surface shadow-menu animate-pop-in flex w-full flex-col gap-5 border p-6 ${wide ? "max-w-2xl" : "max-w-lg"}`}
      >
        <div className="flex items-center justify-between gap-4">
          <h2 className="font-display text-lg font-medium tracking-tight">
            {title}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="rounded-chip text-fg-subtle hover:bg-raised hover:text-fg grid size-8 cursor-pointer place-items-center"
          >
            <X className="size-4" />
          </button>
        </div>
        {children}
      </div>
    </div>,
    document.body,
  );
}
