import type { DeckLook, Slide } from "~/features/decks/deck";
import { useLayoutEffect, useRef, useState } from "react";
import { cn } from "@soroi/ui";
import { playTransition } from "~/features/present/transition";
import { SlideLayer } from "~/features/slides/components/SlideLayer";

// A slide that moves to the next one like the presenter does: a fade, and words that are on both
// slides glide to their new place.
export function GlideSlide({
  slide,
  look,
  className,
}: {
  slide: Slide;
  look: DeckLook;
  className?: string;
}) {
  const layers = useRef(new Map<string, HTMLDivElement>());
  const [pair, setPair] = useState<{ current: Slide; leaving: Slide | null }>({
    current: slide,
    leaving: null,
  });
  if (pair.current !== slide)
    setPair({
      current: slide,
      leaving: pair.current.id === slide.id ? pair.leaving : pair.current,
    });

  const leavingId = pair.leaving?.id;
  useLayoutEffect(() => {
    const from = leavingId ? layers.current.get(leavingId) : null;
    const to = layers.current.get(slide.id);
    if (!from || !to || from === to) return;
    let live = true;
    void playTransition(from, to).then(() => {
      if (live) setPair((old) => ({ ...old, leaving: null }));
    });
    return () => {
      live = false;
    };
  }, [slide.id, leavingId]);

  const shown = [pair.leaving, slide].filter(
    (item, at, all): item is Slide =>
      !!item && all.findIndex((other) => other?.id === item.id) === at,
  );
  return (
    <div className={cn("slide-box", className)}>
      {shown.map((item) => (
        <div
          key={item.id}
          ref={(element) => {
            if (element) layers.current.set(item.id, element);
            else layers.current.delete(item.id);
          }}
          aria-hidden={item.id !== slide.id}
          className="absolute inset-0"
        >
          <SlideLayer
            slide={item.id === slide.id ? slide : item}
            look={look}
            drawing
          />
        </div>
      ))}
    </div>
  );
}
