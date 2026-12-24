import { useRef } from "react";
import { TrailHero, TrailReplay, TrailWord, useFrames } from "@soroi/ui";
import { HeroGrid } from "~/features/landing/components/HeroGrid";
import {
  heroFrames,
  heroLabel,
  tallLayout,
  wideLayout,
} from "~/features/landing/hero-script";

export function HeroDemo({ signInHref }: { signInHref: string }) {
  const stage = useRef<HTMLDivElement>(null);
  const film = useFrames({
    frames: heroFrames.wide,
    still: heroFrames.wide.length - 1,
    loop: false,
    stage,
  });
  return (
    <TrailHero
      title={
        <>
          Watch the <TrailWord>total</TrailWord> keep up
        </>
      }
      lead="Type what things cost and click the cells to add up. Change a price later, and every sum that needs it is right again."
      signInHref={signInHref}
      shown={["hub"]}
    >
      <div
        ref={stage}
        role="img"
        aria-label={heroLabel}
        className="sheets-hero rounded-panel shadow-menu"
      >
        <span data-sheet="hub" className="sheets-hub" />
        <div inert className="hidden lg:block">
          <HeroGrid
            layout={wideLayout}
            scene={heroFrames.wide[film.index]!.scene}
          />
        </div>
        <div inert className="lg:hidden">
          <HeroGrid
            layout={tallLayout}
            scene={heroFrames.tall[film.index]!.scene}
          />
        </div>
      </div>
      <TrailReplay film={film} again="Count it again" />
    </TrailHero>
  );
}
