import { useRef } from "react";
import { TrailHero, TrailReplay, TrailWord, useFrames } from "@soroi/ui";
import { DemoGraph } from "~/features/landing/components/DemoGraph";
import { HeroRequest } from "~/features/landing/components/HeroRequest";
import { HeroTerminal } from "~/features/landing/components/HeroTerminal";
import { heroFrames, startScene } from "~/features/landing/hero-script";

export function HeroDemo({ signInHref }: { signInHref: string }) {
  const stage = useRef<HTMLDivElement>(null);
  const film = useFrames({
    frames: heroFrames,
    still: heroFrames.length - 1,
    loop: false,
    stage,
  });
  const scene = heroFrames[film.index]?.scene ?? startScene;
  const writing = scene.terminal > 0;
  return (
    <TrailHero
      title={
        <>
          Push, review and <TrailWord>merge</TrailWord>
        </>
      }
      lead="Soroi Git hosts your repositories. Push a branch, talk about the changes line by line, and merge them with one click."
      signInHref={signInHref}
      shown={[
        "hub",
        ...(writing ? ["push"] : []),
        ...(scene.merged ? ["main"] : []),
      ]}
    >
      <div
        ref={stage}
        role="img"
        aria-label="A merge request with one changed line. Jaan asks for an earlier closing time, Mari pushes the change, the checks pass, Jaan approves and the branch is merged into main."
        className="git-stage"
      >
        <div inert className="contents">
          <HeroRequest scene={scene} />
          <div
            data-sheet="push"
            data-out={writing || undefined}
            className="trail-sheet"
          >
            <HeroTerminal scene={scene} />
          </div>
          <div
            data-sheet="main"
            data-out={scene.merged || undefined}
            className="trail-sheet git-main"
          >
            <div className="rounded-panel bg-surface shadow-menu py-3">
              <DemoGraph state="merged" />
            </div>
          </div>
        </div>
      </div>
      <TrailReplay film={film} again="Merge again" />
    </TrailHero>
  );
}
