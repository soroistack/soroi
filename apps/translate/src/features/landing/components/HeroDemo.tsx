import { useRef } from "react";
import { TrailHero, TrailReplay, TrailWord, useFrames } from "@soroi/ui";
import { HeroSheet } from "~/features/landing/components/HeroSheet";
import { HeroSite } from "~/features/landing/components/HeroSite";
import { heroFrames } from "~/features/landing/hero-script";

export function HeroDemo({ signInHref }: { signInHref: string }) {
  const stage = useRef<HTMLDivElement>(null);
  const film = useFrames({
    frames: heroFrames,
    still: heroFrames.length - 1,
    loop: false,
    stage,
  });
  const scene = heroFrames[film.index]!.scene;

  return (
    <TrailHero
      title={
        <>
          Translate your <TrailWord>app</TrailWord> in one sheet
        </>
      }
      lead="Every text of your app is a row, every language a column. Fill in what is missing, then pull the texts into your code."
      signInHref={signInHref}
      shown={[
        "hub",
        ...(scene.command > 0 ? ["pull"] : []),
        ...(scene.pulled ? ["button"] : []),
      ]}
    >
      <div
        ref={stage}
        role="img"
        aria-label="A new text, Book a boat, comes into the sheet of a boat rental site. Liis writes it in Estonian and her own agent writes it in Finnish. The texts are pulled into the code, and the site shows the new button in Estonian."
      >
        <div inert className="tr-desk">
          <HeroSheet scene={scene} />
          <HeroSite locale={scene.site} />
        </div>
      </div>
      <TrailReplay film={film} again="Translate it again" />
    </TrailHero>
  );
}
