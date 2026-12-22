import type { DeckLook, Slide } from "~/features/decks/deck";
import { cn } from "@soroi/ui";
import { Copy, Trash2 } from "lucide-react";
import { SlideView } from "~/features/slides/components/SlideView";

export function SlideListItem({
  slide,
  look,
  number,
  selected,
  dropBefore,
  dropAfter,
  onSelect,
  onDragStart,
  onDragOver,
  onDuplicate,
  onDelete,
}: {
  slide: Slide;
  look: DeckLook;
  number: number;
  selected: boolean;
  dropBefore: boolean;
  dropAfter: boolean;
  onSelect: () => void;
  onDragStart: () => void;
  onDragOver: (after: boolean) => void;
  onDuplicate: () => void;
  onDelete?: () => void;
}) {
  return (
    <li
      draggable
      onDragStart={(event) => {
        event.dataTransfer.effectAllowed = "move";
        onDragStart();
      }}
      onDragOver={(event) => {
        event.preventDefault();
        const box = event.currentTarget.getBoundingClientRect();
        onDragOver(event.clientY > box.top + box.height / 2);
      }}
      className="group/item relative"
    >
      {dropBefore ? (
        <span className="bg-accent absolute -top-1 right-0 left-5 h-0.5 rounded-full" />
      ) : null}
      <button
        id={`slide-${slide.id}`}
        type="button"
        onClick={onSelect}
        aria-current={selected ? "true" : undefined}
        className={cn(
          "rounded-control flex w-full items-start gap-2 p-1.5 text-left transition-colors",
          selected ? "bg-raised" : "hover:bg-raised/50",
        )}
      >
        <span
          className={cn(
            "text-caption w-3 shrink-0 text-right tabular-nums",
            selected ? "text-fg" : "text-fg-subtle",
          )}
        >
          {number}
        </span>
        <span className={cn("min-w-0 flex-1", slide.appendix && "opacity-50")}>
          <SlideView
            slide={slide}
            look={look}
            className="pointer-events-none rounded-sm"
          />
        </span>
      </button>
      <span className="absolute top-2.5 right-2.5 flex gap-0.5 opacity-0 transition-opacity group-hover/item:opacity-100 focus-within:opacity-100">
        <button
          type="button"
          title="Duplicate"
          aria-label="Duplicate slide"
          onClick={onDuplicate}
          className="bg-canvas/85 text-fg-muted hover:text-fg rounded-chip flex size-6 items-center justify-center transition-colors"
        >
          <Copy className="size-3.5" />
        </button>
        {onDelete ? (
          <button
            type="button"
            title="Delete"
            aria-label="Delete slide"
            onClick={onDelete}
            className="bg-canvas/85 text-fg-muted hover:text-danger rounded-chip flex size-6 items-center justify-center transition-colors"
          >
            <Trash2 className="size-3.5" />
          </button>
        ) : null}
      </span>
      {dropAfter ? (
        <span className="bg-accent absolute right-0 -bottom-1 left-5 h-0.5 rounded-full" />
      ) : null}
    </li>
  );
}
