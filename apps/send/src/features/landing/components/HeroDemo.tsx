import { useRef } from "react";
import { TrailHero, TrailReplay, TrailWord, useFrames } from "@soroi/ui";
import { Envelope } from "~/features/landing/components/Envelope";
import { HeroCode } from "~/features/landing/components/HeroCode";
import { HeroInbox } from "~/features/landing/components/HeroInbox";
import { PasswordMail } from "~/features/landing/components/PasswordMail";
import { Receipt } from "~/features/landing/components/Receipt";
import { heroCalls, heroFrames } from "~/features/landing/hero-script";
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
  const tripOf = (id: string) =>
    scene.trips[heroCalls.findIndex((call) => call.id === id)]!;
  return (
    <TrailHero
      title={
        <>
          Send <span className="whitespace-nowrap">e-mail</span> from your{" "}
          <TrailWord>code</TrailWord>
        </>
      }
      lead="Receipts, password links and invites leave your app with one call, from your own domain. Use the Soroi SDK, or plain HTTP from any language."
      signInHref={signInHref}
      shown={["hub"]}
    >
      <div
        ref={stage}
        role="img"
        aria-label="The code of an online shop calls Send two times. The first call puts a receipt in the inbox of Grete. The second one puts a link for a new password in the inbox of Kati."
        className="send-stage"
      >
        <div ref={track} inert data-side={scene.side} className="send-track">
          <HeroCode scene={scene} />
          <div className="send-theirs">
            <HeroInbox
              id="grete"
              address="grete.saar@kodupost.ee"
              arrived={scene.trips[0] === "arrived"}
              older={[
                ["Nõmme Spordikeskus", "Swimming starts at 18.30 from January"],
                ["Mari Tamm", "Photos from Saturday"],
                ["Tartu Maja", "Meter readings for December"],
                ["Helena", "Can you take the dog on Friday?"],
              ]}
            >
              <Receipt />
            </HeroInbox>
            <HeroInbox
              id="kati"
              address="kati.kask@kodupost.ee"
              arrived={scene.trips[1] === "arrived"}
              older={[
                ["Jaan Kask", "Keys are under the blue pot"],
                ["Võsu saunad", "Your sauna on Saturday at 17.00"],
                ["Tamm Aiad", "Offer for the apple trees"],
                ["Liis", "Recipe for the rye bread"],
              ]}
            >
              <PasswordMail />
            </HeroInbox>
          </div>
          <svg aria-hidden className="trail-threads">
            {routes.map(({ id, d, end }) => (
              <g key={id} data-drawn={tripOf(id) !== "waits" || undefined}>
                <path d={d} pathLength={1} />
                <circle cx={end[0]} cy={end[1]} r="5" />
              </g>
            ))}
          </svg>
          {routes.map(({ id, d }) => (
            <Envelope key={id} route={d} trip={tripOf(id)} />
          ))}
        </div>
      </div>
      <TrailReplay film={film} again="Send again" />
    </TrailHero>
  );
}
