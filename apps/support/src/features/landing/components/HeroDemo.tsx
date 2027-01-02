import { useRef } from "react";
import { TrailHero, TrailReplay, TrailWord, useFrames } from "@soroi/ui";
import { HeroInbox } from "~/features/landing/components/HeroInbox";
import { HeroSite } from "~/features/landing/components/HeroSite";
import { heroFrames } from "~/features/landing/hero-script";
import { useHeroThreads } from "~/features/landing/use-hero-threads";

export function HeroDemo({ signInHref }: { signInHref: string }) {
  const stage = useRef<HTMLDivElement>(null);
  const track = useRef<HTMLDivElement>(null);
  const film = useFrames({
    frames: heroFrames,
    still: heroFrames.length - 1,
    loop: false,
    stage,
  });
  const { scene } = heroFrames[film.index]!;
  const threads = useHeroThreads(track, scene);
  const drawn = { question: scene.arrived, answer: scene.delivered };
  return (
    <TrailHero
      title={
        <>
          Answer customers from one <TrailWord>inbox</TrailWord>
        </>
      }
      lead="They ask in a chat on your site or by e-mail. Your team sees every question in one place and answers there."
      signInHref={signInHref}
      shown={["hub"]}
    >
      <div
        ref={stage}
        role="img"
        aria-label="An e-mail and a question from the chat on a website land in one inbox. Liis answers the question, and the answer shows in the chat right away. Jaan takes the e-mail."
        className="support-stage"
      >
        <div ref={track} inert data-side={scene.side} className="support-track">
          <HeroSite scene={scene} />
          <HeroInbox scene={scene} />
          <svg aria-hidden className="trail-threads">
            {threads.map(({ id, d, end }) => (
              <g
                key={id}
                data-way={id}
                data-drawn={drawn[id as keyof typeof drawn] || undefined}
              >
                <path d={d} pathLength={1} />
                <circle cx={end[0]} cy={end[1]} r="5" />
              </g>
            ))}
          </svg>
        </div>
      </div>
      <TrailReplay film={film} again="Answer again" />
    </TrailHero>
  );
}
