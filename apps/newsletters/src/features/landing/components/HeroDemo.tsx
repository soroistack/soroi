import { useRef, useState } from "react";
import { TrailHero, TrailReplay, TrailWord, useFrames } from "@soroi/ui";
import { HeroAsks } from "~/features/landing/components/HeroAsks";
import { HeroMail } from "~/features/landing/components/HeroMail";
import { HeroPeople } from "~/features/landing/components/HeroPeople";
import {
  demoAsks,
  heroFrames,
  PRESS_FRAME,
} from "~/features/landing/hero-script";
import { useHeroThreads } from "~/features/landing/use-hero-threads";

export function HeroDemo({ signInHref }: { signInHref: string }) {
  const stage = useRef<HTMLDivElement>(null);
  const [chosenId, setChosenId] = useState(demoAsks[0]!.id);
  const chosen = demoAsks.find((item) => item.id === chosenId)!;
  const film = useFrames({
    frames: heroFrames,
    still: heroFrames.length - 1,
    loop: false,
    stage,
  });
  const scene = heroFrames[film.index]!;
  const threads = useHeroThreads(stage, chosenId);
  return (
    <TrailHero
      title={
        <>
          Ask for a <TrailWord>newsletter</TrailWord> and send it
        </>
      }
      lead="Tell your AI agent the news, and it designs the mail. You change the words and send it to the customers who said yes."
      signInHref={signInHref}
      shown={["hub"]}
    >
      <div ref={stage} className="news-stage">
        <HeroAsks
          chosen={chosenId}
          onChoose={(id) => {
            setChosenId(id);
            film.playFrom(0);
          }}
        />
        <HeroMail
          chosen={chosen}
          isPressed={scene.isPressed}
          onSend={() => film.playFrom(PRESS_FRAME)}
        />
        <HeroPeople chosen={chosen} arrived={scene.arrived} />
        <svg aria-hidden className="trail-threads news-threads">
          {threads.map(({ id, d, end }) => (
            <g
              key={id}
              data-drawn={
                (id === "ask" ? scene.isDesigned : scene.isSent) || undefined
              }
            >
              <path d={d} pathLength={1} />
              <circle cx={end[0]} cy={end[1]} r="5" />
            </g>
          ))}
        </svg>
      </div>
      <TrailReplay film={film} again="Play again" />
    </TrailHero>
  );
}
