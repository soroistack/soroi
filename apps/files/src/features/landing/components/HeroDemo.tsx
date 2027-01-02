import { useRef } from "react";
import { TrailHero, TrailReplay, TrailWord, useFrames } from "@soroi/ui";
import { HeroFolder } from "~/features/landing/components/HeroFolder";
import { HeroPreview } from "~/features/landing/components/HeroPreview";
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
          Keep your <TrailWord>files</TrailWord> in one place
        </>
      }
      lead="Put files and whole folders here and open them in any browser. When someone else needs a folder, send a link."
      signInHref={signInHref}
      shown={[scene.dropped && "hub", scene.opened && "preview"].filter(
        (id) => id !== false,
      )}
    >
      <div
        ref={stage}
        role="img"
        aria-label="The folder Kitchen is dropped into Soroi Files, next to Taxes 2026 and Budget. Its five files upload, the floor plan opens in the browser, and the folder gets a link"
      >
        <div inert className="files-desk">
          <HeroFolder scene={scene} />
          <div
            data-sheet="preview"
            data-out={scene.opened || undefined}
            className="trail-sheet"
          >
            <HeroPreview />
          </div>
        </div>
      </div>
      <TrailReplay film={film} again="Drop it again" />
    </TrailHero>
  );
}
