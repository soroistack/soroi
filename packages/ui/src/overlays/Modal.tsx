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
      className="bg-scrim fixed inset-0 z-50 flex items-start justify-center overflow-y-auto px-3 py-4 backdrop-blur-sm sm:px-4 sm:py-16"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
      onKeyDown={(event) => {
        if (event.key !== "Escape") return;
        // Closes only this dialog, not one it opened from.
        event.stopPropagation();
        onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={`rounded-panel border-line-strong bg-surface shadow-menu animate-pop-in flex w-full flex-col gap-4 border p-4 sm:gap-5 sm:p-6 ${wide ? "max-w-2xl" : "max-w-lg"}`}
      >
        <div className="flex items-center justify-between gap-4">
          <h2 className="font-display min-w-0 text-base font-medium tracking-tight wrap-break-word sm:text-lg">
            {title}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="rounded-chip text-fg-subtle hover:bg-raised hover:text-fg grid size-8 shrink-0 cursor-pointer place-items-center"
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
