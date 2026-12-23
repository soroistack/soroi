import { useRef } from "react";
import { TrailHero, TrailReplay, TrailWord, useFrames } from "@soroi/ui";
import { ChevronLeft, ChevronRight, X } from "lucide-react";
import { GlideSlide } from "~/features/landing/components/GlideSlide";
import { HeroFields } from "~/features/landing/components/HeroFields";
import { HeroThreads } from "~/features/landing/components/HeroThreads";
import { demoDeck, demoLook } from "~/features/landing/demo-deck";
import { heroFrames } from "~/features/landing/hero-script";
import { SlideView } from "~/features/slides/components/SlideView";

export function HeroDemo({ signInHref }: { signInHref: string }) {
  const stage = useRef<HTMLDivElement>(null);
  const desk = useRef<HTMLDivElement>(null);
  const film = useFrames({
    frames: heroFrames,
    still: heroFrames.length - 1,
    loop: false,
    stage,
  });
  const scene = heroFrames[film.index]?.scene;
  if (!scene) return null;
  const { presenting } = scene;
  const deck = demoDeck.map((slide) =>
    slide.id === scene.slide.id ? scene.slide : slide,
  );
  const at = Math.max(
    0,
    deck.findIndex((slide) => slide.id === (presenting ?? scene.slide.id)),
  );
  return (
    <TrailHero
      title={
        <>
          Slides from plain <TrailWord>words</TrailWord>
        </>
      }
      lead="Type what you want to say. Slides lays it out, draws the chart and puts it on the big screen."
      signInHref={signInHref}
      shown={["hub"]}
    >
      <div
        ref={stage}
        role="img"
        aria-label="A title and five rows of numbers are typed and become a slide with a bar chart. Then the deck is presented."
        className="slides-stage slides-follow"
      >
        <div
          ref={desk}
          inert
          data-presenting={presenting !== null || undefined}
          className="slides-desk"
        >
          <span data-sheet="hub" className="slides-hub" />
          <HeroFields scene={scene} />
          <div className="slides-strip">
            {deck.map((slide) => (
              <div
                key={slide.id}
                data-current={slide.id === scene.slide.id || undefined}
                className="slides-thumb"
              >
                <SlideView
                  slide={slide}
                  look={demoLook}
                  className="rounded-sm"
                />
              </div>
            ))}
          </div>
          <div className="slides-dark" />
          <div className="slides-room">
            <div className="slides-screen">
              <GlideSlide
                slide={deck[at] ?? scene.slide}
                look={demoLook}
                className="slides-live"
              />
            </div>
          </div>
          <div className="slides-pill">
            <ChevronLeft className="size-4" />
            <span className="text-caption min-w-14 text-center tabular-nums">
              {at + 1} / {deck.length}
            </span>
            <span
              data-pressed={scene.pressed || undefined}
              className="slides-next"
            >
              <ChevronRight className="size-4" />
            </span>
            <X className="size-4" />
          </div>
          <HeroThreads
            desk={desk}
            wired={scene.wired}
            hidden={presenting !== null}
          />
        </div>
      </div>
      <TrailReplay film={film} again="Type it again" />
    </TrailHero>
  );
}
