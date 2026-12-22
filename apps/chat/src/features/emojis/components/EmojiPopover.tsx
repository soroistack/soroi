import type { ReactNode } from "react";
import type { EmojiChoice } from "~/features/emojis/emoji-search";
import { useState } from "react";
import { createPortal } from "react-dom";
import { EmojiPicker } from "~/features/emojis/components/EmojiPicker";

const WIDTH = 352;
const HEIGHT = 420;
const GAP = 6;

// A button that opens the emoji picker next to it. The picker goes to <body>, so the scrolling
// message list does not clip it and the hover toolbar does not hide it.
export function EmojiPopover({
  label,
  onPick,
  onClose,
  className,
  children,
}: {
  label: string;
  onPick: (choice: EmojiChoice) => void;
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
                <EmojiPicker
                  onClose={close}
                  onPick={(choice) => {
                    close();
                    onPick(choice);
                  }}
                />
              </div>
            </>,
            document.body,
          )
        : null}
    </>
  );
}
