import type { DeckLook, Slide, SlideKind } from "~/features/decks/deck";
import { useState } from "react";
import { AddSlideMenu } from "~/features/editor/components/AddSlideMenu";
import { SlideListItem } from "~/features/editor/components/SlideListItem";

/** The slides in order. Drag a slide to move it; Up and Down pick the slide before or after. */
export function SlideList({
  slides,
  look,
  selectedId,
  onSelect,
  onOrder,
  onAdd,
  onDuplicate,
  onDelete,
}: {
  slides: Slide[];
  look: DeckLook;
  selectedId: string;
  onSelect: (id: string) => void;
  onOrder: (ids: string[]) => void;
  onAdd: (kind: SlideKind) => void;
  onDuplicate: (slide: Slide) => void;
  onDelete: (slide: Slide) => void;
}) {
  const [dragged, setDragged] = useState<string | null>(null);
  const [dropAt, setDropAt] = useState<number | null>(null);

  function drop() {
    if (dragged !== null && dropAt !== null) {
      const ids = slides
        .map((slide) => slide.id)
        .filter((id) => id !== dragged);
      const from = slides.findIndex((slide) => slide.id === dragged);
      ids.splice(dropAt > from ? dropAt - 1 : dropAt, 0, dragged);
      if (ids.join() !== slides.map((slide) => slide.id).join()) onOrder(ids);
    }
    setDragged(null);
    setDropAt(null);
  }

  return (
    <nav
      aria-label="Slides"
      className="bg-surface/60 flex w-44 shrink-0 flex-col overflow-y-auto lg:w-52"
      onKeyDown={(event) => {
        const at = slides.findIndex((slide) => slide.id === selectedId);
        const next =
          event.key === "ArrowDown"
            ? slides[at + 1]
            : event.key === "ArrowUp"
              ? slides[at - 1]
              : null;
        if (!next) return;
        event.preventDefault();
        onSelect(next.id);
        document.getElementById(`slide-${next.id}`)?.focus();
      }}
    >
      <ol
        className="flex flex-col gap-1 p-3"
        onDragEnd={drop}
        onDrop={drop}
        onDragOver={(event) => event.preventDefault()}
      >
        {slides.map((slide, at) => (
          <SlideListItem
            key={slide.id}
            slide={slide}
            look={look}
            number={at + 1}
            selected={slide.id === selectedId}
            dropBefore={dropAt === at}
            dropAfter={dropAt === slides.length && at === slides.length - 1}
            onSelect={() => onSelect(slide.id)}
            onDragStart={() => setDragged(slide.id)}
            onDragOver={(after) => setDropAt(after ? at + 1 : at)}
            onDuplicate={() => onDuplicate(slide)}
            onDelete={slides.length > 1 ? () => onDelete(slide) : undefined}
          />
        ))}
      </ol>
      <div className="px-3 pb-3">
        <AddSlideMenu onAdd={onAdd} />
      </div>
    </nav>
  );
}
