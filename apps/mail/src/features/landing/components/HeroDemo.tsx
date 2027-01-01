import { useRef } from "react";
import { TrailHero, TrailReplay, TrailWord, useFrames } from "@soroi/ui";
import { HeroList } from "~/features/landing/components/HeroList";
import { HeroMail } from "~/features/landing/components/HeroMail";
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
          All your Gmail in <TrailWord>one list</TrailWord>
        </>
      }
      lead="Read and answer the mail of every address you have, without leaving the keyboard. You keep your addresses, and your answers still leave from Gmail."
      signInHref={signInHref}
      shown={scene.open ? ["hub", "open"] : ["hub"]}
    >
      <div
        ref={stage}
        role="img"
        aria-label="The mail of two Gmail addresses in one list. A mail from Rain opens with the Enter key, gets an answer and is sent."
        className="mail-stage"
      >
        <div inert className="contents">
          <HeroList scene={scene} />
          <div
            data-sheet="open"
            data-out={scene.open || undefined}
            className="trail-sheet"
          >
            <HeroMail scene={scene} />
          </div>
        </div>
      </div>
      <TrailReplay film={film} again="Answer again" />
    </TrailHero>
  );
}
