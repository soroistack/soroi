import { useRef } from "react";
import { TrailHero, TrailReplay, TrailWord, useFrames } from "@soroi/ui";
import { HeroInbox } from "~/features/landing/components/HeroInbox";
import { HeroSite } from "~/features/landing/components/HeroSite";
import { MailCard } from "~/features/landing/components/MailCard";
import { demoTime, grete } from "~/features/landing/demo-inbox";
import { answer, heroFrames } from "~/features/landing/hero-script";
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
  const threads = useHeroThreads(track, scene.asked);
  const drawn = { question: scene.arrived, answer: scene.mailed };
  return (
    <TrailHero
      title={
        <>
          They{" "}
          <span className="whitespace-nowrap">
            <TrailWord>left</TrailWord>,
          </span>{" "}
          your answer follows
        </>
      }
      lead="Customers ask in a chat on your site or by e-mail. Your team answers from one inbox, and if the page is closed by then, the answer arrives by e-mail."
      signInHref={signInHref}
      shown={["hub"]}
    >
      <div
        ref={stage}
        role="img"
        aria-label="A customer asks in the chat on a website, leaves an address and closes the page. The next morning Liis answers in the inbox, and the answer arrives as an e-mail."
        className="support-stage"
      >
        <div ref={track} inert data-side={scene.side} className="support-track">
          <div data-sheet="hub" className="support-theirs">
            <HeroSite scene={scene} />
            <div
              data-stop="mail"
              data-out={scene.mailed || undefined}
              className="support-mail"
            >
              <MailCard
                subject={grete.conversation.subject}
                time={demoTime(answer.createdAt)}
                body={answer.body}
              />
            </div>
          </div>
          <HeroInbox scene={scene} />
          <svg aria-hidden className="trail-threads">
            {threads.map(({ id, d, end }) => (
              <g
                key={id}
                data-drawn={drawn[id as keyof typeof drawn] || undefined}
              >
                <path d={d} pathLength={1} />
                <circle cx={end[0]} cy={end[1]} r="5" />
              </g>
            ))}
          </svg>
        </div>
      </div>
      <TrailReplay film={film} again="Ask again" />
    </TrailHero>
  );
}
