import { useRef } from "react";
import { TrailHero, TrailReplay, TrailWord, useFrames } from "@soroi/ui";
import { HeroCode } from "~/features/landing/components/HeroCode";
import { HeroPage } from "~/features/landing/components/HeroPage";
import { heroFrames } from "~/features/landing/hero-script";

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
          API docs that keep up with your <TrailWord>code</TrailWord>
        </>
      }
      lead="Your own agent reads the code and writes the docs. Your team opens them in the browser, and your customers get a public page, here or on your site."
      signInHref={signInHref}
      shown={scene.saved ? ["hub", "docs"] : ["hub"]}
    >
      <div
        ref={stage}
        role="img"
        aria-label="A developer asks an agent to add guests to a booking and to update the API docs. The agent changes the code, and the docs page of the endpoint shows the new field at once."
        className="grid items-center gap-12 lg:grid-cols-9 lg:gap-24"
      >
        <div inert className="lg:col-span-4">
          <HeroCode scene={scene} />
        </div>
        <div inert className="lg:col-span-5">
          <HeroPage scene={scene} />
        </div>
      </div>
      <TrailReplay film={film} again="Play again" />
    </TrailHero>
  );
}
