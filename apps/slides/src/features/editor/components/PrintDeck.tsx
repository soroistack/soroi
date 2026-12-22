import type { DeckLook, Slide } from "~/features/decks/deck";
import { createPortal } from "react-dom";
import { SlideView } from "~/features/slides/components/SlideView";

/** Every slide, appendix included, one per printed page. Only shows in print. */
export function PrintDeck({
  slides,
  look,
}: {
  slides: Slide[];
  look: DeckLook;
}) {
  return createPortal(
    <div className="print-deck">
      {slides.map((slide) => (
        <SlideView
          key={slide.id}
          slide={slide}
          look={look}
          className="print-slide"
        />
      ))}
    </div>,
    document.body,
  );
}
