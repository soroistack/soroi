import { useRef } from "react";
import { TrailHero, TrailReplay, TrailWord, useFrames } from "@soroi/ui";
import { HeroAgent } from "~/features/landing/components/HeroAgent";
import { HeroDesign } from "~/features/landing/components/HeroDesign";
import { HeroLook } from "~/features/landing/components/HeroLook";
import { HeroSizes } from "~/features/landing/components/HeroSizes";
import { bunRound } from "~/features/landing/demo-posts";
import { heroFrames } from "~/features/landing/hero-script";

const designs = [bunRound[0]!, bunRound[2]!, bunRound[1]!];

export function HeroDemo({ signInHref }: { signInHref: string }) {
  const stage = useRef<HTMLDivElement>(null);
  const film = useFrames({
    frames: heroFrames,
    still: heroFrames.length - 1,
    loop: false,
    stage,
  });
  const { scene } = heroFrames[film.index]!;
  return (
    <TrailHero
      title={
        <>
          Make posts in your <TrailWord>brand's look</TrailWord>
        </>
      }
      lead="Ask your own AI agent for a few designs, pick one and change it by hand. Then download it in every size for Instagram, Facebook and Google Ads."
      signInHref={signInHref}
      shown={[
        scene.designs > 0 && "hub",
        scene.designs > 0 && "round",
        scene.sizes > 0 && "sizes",
      ].filter((id) => id !== false)}
    >
      <div
        ref={stage}
        role="img"
        aria-label="Mari asks her own AI agent for a post about cream buns. Three designs in the colours and the font of her bakery come in. She picks one, writes a new headline on the canvas and gets the post in ten sizes, in one zip."
        className="posts-desk"
      >
        <div className="posts-ask">
          <HeroAgent scene={scene} />
          <HeroLook />
        </div>
        <div data-sheet="round" className="posts-round">
          <span data-sheet="hub" className="posts-hub" />
          {designs.map((spec, i) => (
            <HeroDesign key={spec.name} spec={spec} index={i} scene={scene} />
          ))}
          <span data-link="sizes" className="posts-exit" />
          <HeroSizes scene={scene} />
        </div>
      </div>
      <TrailReplay film={film} again="Ask again" />
    </TrailHero>
  );
}
