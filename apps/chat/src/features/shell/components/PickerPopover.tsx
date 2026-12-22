import type { ReactNode } from "react";
import { useState } from "react";
import { createPortal } from "react-dom";

const WIDTH = 352;
const HEIGHT = 420;
const GAP = 6;

// A button that opens a picker (emojis, GIFs) next to it. The picker goes to <body>, so the scrolling
// message list does not clip it and the hover toolbar does not hide it.
export function PickerPopover({
  label,
  picker,
  onClose,
  className,
  children,
}: {
  label: string;
  picker: (close: () => void) => ReactNode;
  onClose?: () => void;
  className?: string;
  children: ReactNode;
}) {
  const [at, setAt] = useState<{ top: number; left: number } | null>(null);

  function open(button: HTMLElement) {
    const rect = button.getBoundingClientRect();
    const width = Math.min(WIDTH, window.innerWidth - 16);
    // Starts at the button's left edge when the picker fits there, else ends at its right edge.
    const left =
      rect.left + width <= window.innerWidth - 8
        ? rect.left
        : Math.max(8, rect.right - width);
    const top =
      rect.top > HEIGHT + GAP + 8
        ? rect.top - HEIGHT - GAP
        : Math.max(
            8,
            Math.min(rect.bottom + GAP, window.innerHeight - HEIGHT - 8),
          );
    setAt({ top, left });
  }

  function close() {
    setAt(null);
    onClose?.();
  }

  return (
    <>
      <button
        type="button"
        aria-label={label}
        title={label}
        aria-haspopup="dialog"
        aria-expanded={Boolean(at)}
        onClick={(event) => (at ? close() : open(event.currentTarget))}
        className={className}
      >
        {children}
      </button>
      {at
        ? createPortal(
            <>
              <div className="fixed inset-0 z-40" onMouseDown={close} />
              <div className="fixed z-50" style={at}>
                {picker(close)}
              </div>
            </>,
            document.body,
          )
        : null}
    </>
  );
}
