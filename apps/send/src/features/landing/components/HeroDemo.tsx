import { useRef } from "react";
import { TrailHero, TrailReplay, TrailWord, useFrames } from "@soroi/ui";
import { Envelope } from "~/features/landing/components/Envelope";
import { HeroInbox } from "~/features/landing/components/HeroInbox";
import { HeroLog } from "~/features/landing/components/HeroLog";
import { HeroServer } from "~/features/landing/components/HeroServer";
import { heroFrames } from "~/features/landing/hero-script";
import { useHeroRoutes } from "~/features/landing/use-hero-routes";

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
  const routes = useHeroRoutes(track);
  const trips = { grete: scene.first, shop: scene.second };
  return (
    <TrailHero
      title={
        <>
          Know if your <span className="whitespace-nowrap">e-mail</span>{" "}
          <TrailWord>arrived</TrailWord>
        </>
      }
      lead="Your apps send receipts, invites and password resets from your own domain. Send shows what happened to each one, and stops writing to addresses that do not exist."
      signInHref={signInHref}
      shown={["hub"]}
    >
      <div
        ref={stage}
        role="img"
        aria-label="An online shop sends three e-mails. The first one arrives in the inbox of Grete. The mail server of an old shop refuses the second one, because the address does not exist. The third one goes to the same address, so Send does not send it."
        className="send-stage"
      >
        <div ref={track} inert data-side={scene.side} className="send-track">
          <HeroLog scene={scene} />
          <div className="send-theirs">
            <HeroInbox arrived={scene.first === "arrived"} />
            <HeroServer refused={scene.refused} />
          </div>
          <svg aria-hidden className="trail-threads">
            {routes.map(({ id, d, end }) => {
              const trip = trips[id as keyof typeof trips];
              return (
                <g
                  key={id}
                  data-drawn={trip !== "waits" || undefined}
                  data-refused={
                    trip === "back" || trip === "home" ? true : undefined
                  }
                >
                  <path d={d} pathLength={1} />
                  <circle cx={end[0]} cy={end[1]} r="5" />
                </g>
              );
            })}
          </svg>
          {routes.map(({ id, d }) => (
            <Envelope
              key={id}
              route={d}
              trip={trips[id as keyof typeof trips]}
            />
          ))}
        </div>
      </div>
      <TrailReplay film={film} again="Send again" />
    </TrailHero>
  );
}
