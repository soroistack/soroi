import type { DeckLook, Slide } from "~/features/decks/deck";
import { inputClasses } from "@soroi/ui";
import { SlideView } from "~/features/slides/components/SlideView";

/** The slide shown large. A click on a part of it jumps to that field in the panel. */
export function SlideStage({
  slide,
  look,
  onNotes,
}: {
  slide: Slide;
  look: DeckLook;
  onNotes: (notes: string) => void;
}) {
  return (
    <div className="flex min-w-0 flex-1 flex-col gap-3 p-4 sm:p-6">
      <div
        className="grid min-h-0 flex-1 place-items-center"
        style={{ containerType: "size" }}
      >
        <div
          className="cursor-text"
          style={{ width: "min(100cqw, calc(100cqh * 16 / 9))" }}
          onClick={(event) => {
            const name = (event.target as HTMLElement).closest<HTMLElement>(
              "[data-field]",
            )?.dataset.field;
            const target = name
              ? document.getElementById(`field-${name}`)
              : null;
            target?.focus();
            target?.scrollIntoView({ block: "nearest", behavior: "smooth" });
          }}
        >
          <SlideView
            slide={slide}
            look={look}
            className="rounded-md shadow-sm"
          />
        </div>
      </div>
      <textarea
        value={slide.notes}
        onChange={(event) => onNotes(event.target.value)}
        placeholder="Speaker notes"
        aria-label="Speaker notes"
        maxLength={4000}
        rows={3}
        className={`${inputClasses} shrink-0 resize-none py-2`}
      />
    </div>
  );
}
