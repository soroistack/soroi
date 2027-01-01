import { useRef } from "react";
import { TrailHero, TrailReplay, TrailWord, useFrames } from "@soroi/ui";
import { HeroInbox } from "~/features/landing/components/HeroInbox";
import { HeroIssue } from "~/features/landing/components/HeroIssue";
import { HeroUptime } from "~/features/landing/components/HeroUptime";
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
          See what <TrailWord>broke</TrailWord> in your code
        </>
      }
      lead="Soroi Monitor collects the errors of all your apps and shows the line that caused each one. It also checks if your sites are up and gives your customers a status page."
      signInHref={signInHref}
      shown={[scene.events > 0 && "hub", scene.open && "issue"].filter(
        (id) => id !== false,
      )}
    >
      <div
        ref={stage}
        role="img"
        aria-label="The order page of a bakery breaks. The error lands in the inbox, counts to 23 and opens on the line of code that caused it. The order page and the status page show that it is down, until the fix."
        className="mon-stage"
      >
        <div inert className="contents">
          <HeroInbox scene={scene} />
          <div
            data-sheet="issue"
            data-out={scene.open || undefined}
            className="trail-sheet mon-issue"
          >
            <HeroIssue scene={scene} />
          </div>
          <HeroUptime scene={scene} />
        </div>
      </div>
      <TrailReplay film={film} again="Break it again" />
    </TrailHero>
  );
}
