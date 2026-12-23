import { useRef } from "react";
import { TrailHero, TrailReplay, TrailWord, useFrames } from "@soroi/ui";
import { HeroFolder } from "~/features/landing/components/HeroFolder";
import { HeroVisitor } from "~/features/landing/components/HeroVisitor";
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
          Send a{" "}
          <span className="whitespace-nowrap">
            <TrailWord>folder</TrailWord>,
          </span>{" "}
          get it back full
        </>
      }
      lead="Share a folder with a link. The other side adds their files to it, without an account."
      signInHref={signInHref}
      shown={[scene.dropped && "hub", scene.opened && "visitor"].filter(
        (id) => id !== false,
      )}
    >
      <div
        ref={stage}
        role="img"
        aria-label="The folder Kitchen is dropped into Soroi Files and gets a link. A carpenter opens the link and adds a quote, a sketch and oak samples, and the three files land in the folder"
      >
        <div inert className="files-desk">
          <HeroFolder scene={scene} />
          <div
            data-sheet="visitor"
            data-out={scene.opened || undefined}
            className="trail-sheet"
          >
            <HeroVisitor scene={scene} />
            <p className="text-fg-muted px-6 pt-3 text-sm">
              Toomas, the carpenter. He has no account, and he does not see the
              budget.
            </p>
          </div>
        </div>
      </div>
      <TrailReplay film={film} again="Send it again" />
    </TrailHero>
  );
}
