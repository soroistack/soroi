import { useRef } from "react";
import { TrailHero, TrailReplay, TrailWord, useFrames } from "@soroi/ui";
import { HeroUnlock } from "~/features/landing/components/HeroUnlock";
import { HeroVault } from "~/features/landing/components/HeroVault";
import { homeItems } from "~/features/landing/demo-home";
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
          Remember <TrailWord>one</TrailWord> password
        </>
      }
      lead="A password manager for you, your family and your team. It keeps the rest, and encrypts it before it leaves your browser."
      signInHref={signInHref}
      shown={[
        "hub",
        ...(scene.unlocked ? homeItems.map((item) => item.id) : []),
      ]}
    >
      <div ref={stage} className="secrets-stage">
        <div inert className="secrets-card min-w-0">
          <HeroUnlock scene={scene} />
        </div>
        <div inert className="secrets-card min-w-0">
          <HeroVault scene={scene} />
        </div>
      </div>
      <TrailReplay film={film} again="Unlock it again" />
    </TrailHero>
  );
}
