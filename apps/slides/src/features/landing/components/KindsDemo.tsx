import type { DeckLook, SlideKind } from "~/features/decks/deck";
import { useEffect, useState } from "react";
import { cn } from "@soroi/ui";
import { SLIDE_KINDS } from "~/features/decks/deck";
import { LookFields } from "~/features/editor/components/LookFields";
import { GlideSlide } from "~/features/landing/components/GlideSlide";
import { demoLook, kindSlides } from "~/features/landing/demo-deck";

export function KindsDemo() {
  const [kind, setKind] = useState<SlideKind>("statement");
  const [look, setLook] = useState<DeckLook>(demoLook);

  // effect: the colour scheme is known only to the browser.
  useEffect(() => {
    if (window.matchMedia("(prefers-color-scheme: dark)").matches)
      setLook((old) => ({ ...old, theme: "dark" }));
  }, []);

  return (
    <div className="bg-raised rounded-control flex flex-col gap-2 p-2 sm:p-3">
      <GlideSlide
        slide={kindSlides[kind]}
        look={look}
        className="rounded-chip"
      />
      <div
        role="radiogroup"
        aria-label="Kind"
        className="flex flex-wrap gap-1 pt-1"
      >
        {SLIDE_KINDS.map((item) => (
          <button
            key={item.kind}
            type="button"
            role="radio"
            aria-checked={kind === item.kind}
            onClick={() => setKind(item.kind)}
            className={cn(
              "rounded-chip h-10 cursor-pointer px-3 text-sm font-medium transition-colors duration-150",
              kind === item.kind
                ? "bg-accent text-accent-ink"
                : "text-fg-muted hover:bg-surface hover:text-fg",
            )}
          >
            {item.label}
          </button>
        ))}
      </div>
      <div className="slides-look">
        <LookFields look={look} onChange={setLook} />
      </div>
    </div>
  );
}
