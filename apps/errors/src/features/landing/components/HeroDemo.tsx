import { useRef } from "react";
import { TrailHero, TrailReplay, TrailWord, useFrames } from "@soroi/ui";
import { HeroIssue } from "~/features/landing/components/HeroIssue";
import { HeroMonitor } from "~/features/landing/components/HeroMonitor";
import { HeroStatusPage } from "~/features/landing/components/HeroStatusPage";
import { UptimeLine } from "~/features/landing/components/UptimeLine";
import { heroFrames } from "~/features/landing/hero-script";

// The status page is tallest with this update. Its hidden copy keeps the height of the demo still.
const tallest = heroFrames.find((frame) => frame.scene.updates === 2)!.scene;

export function HeroDemo({ signInHref }: { signInHref: string }) {
  const stage = useRef<HTMLDivElement>(null);
  const film = useFrames({
    frames: heroFrames,
    still: heroFrames.length - 1,
    loop: false,
    stage,
  });
  const { scene } = heroFrames[film.index]!;
  const shown = [
    scene.fell && "hub",
    scene.events > 0 && "issue",
    scene.page && "page",
  ].filter((id) => id !== false);
  return (
    <TrailHero
      title={
        <>
          What{" "}
          <span className="whitespace-nowrap">
            <TrailWord>broke</TrailWord>,
          </span>{" "}
          where, and when
        </>
      }
      lead="Soroi Monitor checks your sites, catches the errors in your code and gives your customers a status page."
      signInHref={signInHref}
      shown={shown}
    >
      <div
        ref={stage}
        role="img"
        aria-label="The order page of a bakery stops answering at 14:02. The error shows its line of code, the status page tells the customers, and at 14:21 the page is back."
        className="mon-stage"
      >
        <UptimeLine scene={scene} />
        <div inert className="contents">
          <HeroMonitor scene={scene} />
          <div
            data-sheet="issue"
            data-out={scene.events > 0 || undefined}
            className="trail-sheet"
          >
            <HeroIssue scene={scene} />
          </div>
          <div
            data-sheet="page"
            data-out={scene.page || undefined}
            className="trail-sheet mon-page"
          >
            <div className="invisible">
              <HeroStatusPage scene={tallest} />
            </div>
            <HeroStatusPage scene={scene} />
          </div>
        </div>
      </div>
      <TrailReplay film={film} again="Break it again" />
    </TrailHero>
  );
}
