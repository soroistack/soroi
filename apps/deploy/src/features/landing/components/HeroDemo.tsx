import { useRef } from "react";
import { TrailHero, TrailReplay, TrailWord, useFrames } from "@soroi/ui";
import { HeroNextApp } from "~/features/landing/components/HeroNextApp";
import { HeroServer } from "~/features/landing/components/HeroServer";
import { HeroSheet } from "~/features/landing/components/HeroSheet";
import { heroFrames } from "~/features/landing/hero-script";

export function HeroDemo({ signInHref }: { signInHref: string }) {
  const stage = useRef<HTMLDivElement>(null);
  const film = useFrames({
    frames: heroFrames,
    still: heroFrames.length - 1,
    loop: false,
    stage,
  });
  const scene = heroFrames[film.index]?.scene;
  if (!scene) return null;
  return (
    <TrailHero
      title={
        <>
          <TrailWord>Push</TrailWord> your code, it goes live
        </>
      }
      lead="Buy a server here and connect a Git repo. Every push builds and runs there, with a domain, HTTPS and a database."
      signInHref={signInHref}
      shown={[
        ...(scene.push ? ["hub"] : []),
        ...(scene.switched ? ["shop"] : []),
        ...(scene.next === "live" ? ["sauna"] : []),
      ]}
    >
      <div
        ref={stage}
        role="img"
        aria-label="Liis pushes a commit to the farm shop. Soroi Deploy builds it, and the shop on its own domain shows the smoked cheese. Then a second app, the sauna, goes live on the same server."
      >
        <div inert className="deploy-stage">
          <div className="flex min-w-0 flex-col gap-4">
            <HeroSheet scene={scene} />
            <HeroNextApp scene={scene} />
          </div>
          <HeroServer scene={scene} />
        </div>
      </div>
      <TrailReplay film={film} again="Push again" />
    </TrailHero>
  );
}
