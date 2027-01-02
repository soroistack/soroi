import type { RefObject } from "react";
import { useEffect, useRef } from "react";
import { CopyButton } from "~/ui/CopyButton";
import { Icon } from "~/ui/Icon";

const iconButton =
  "rounded-chip hover:bg-raised text-fg-subtle hover:text-fg inline-grid size-8 shrink-0 cursor-pointer place-items-center transition-colors";

export function LinkPopover({
  href,
  top,
  left,
  startInField,
  containerRef,
  onApply,
  onRemove,
  onClose,
  onFocusLeave,
}: {
  href: string;
  top: number;
  left: number;
  startInField: boolean;
  containerRef: RefObject<HTMLDivElement | null>;
  onApply: (href: string) => void;
  onRemove: () => void;
  onClose: () => void;
  onFocusLeave: (next: EventTarget | null) => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  // effect: opened from the bar, the person types the address next. autoFocus would run before
  // containerRef is set, and the editor's blur would then close the popover.
  useEffect(() => {
    if (startInField) inputRef.current?.focus();
  }, [startInField]);

  return (
    <div
      ref={containerRef}
      style={{ top, left }}
      className="rounded-control bg-surface shadow-menu absolute z-50 flex w-80 items-center gap-0.5 p-1 text-sm"
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget))
          onFocusLeave(event.relatedTarget);
      }}
      onMouseDown={(event) => {
        if (!(event.target instanceof HTMLInputElement)) event.preventDefault();
      }}
    >
      <input
        ref={inputRef}
        key={href}
        defaultValue={href}
        aria-label="Link"
        placeholder="Paste a link"
        spellCheck={false}
        className="rounded-chip text-fg placeholder:text-fg-subtle focus-visible:bg-raised h-8 min-w-0 flex-1 truncate bg-transparent px-2 outline-none"
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            event.preventDefault();
            onApply(event.currentTarget.value);
          }
          if (event.key === "Escape") {
            event.preventDefault();
            // A dialog around the editor closes on Escape. It listens in React and on the document.
            event.stopPropagation();
            event.nativeEvent.stopImmediatePropagation();
            onClose();
          }
        }}
      />
      {href && (
        <>
          <a
            href={href}
            target="_blank"
            rel="noreferrer noopener"
            aria-label="Open link"
            title="Open link"
            className={iconButton}
          >
            <Icon name="external" className="size-4" />
          </a>
          <CopyButton text={href} label="Copy link" />
          <button
            type="button"
            aria-label="Remove link"
            title="Remove link"
            className={iconButton}
            onClick={onRemove}
          >
            <Icon name="trash" className="size-4" />
          </button>
        </>
      )}
    </div>
  );
}
