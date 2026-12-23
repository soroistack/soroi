import { useRef } from "react";
import { TrailHero, TrailReplay, TrailWord, useFrames } from "@soroi/ui";
import { HeroPerson } from "~/features/landing/components/HeroPerson";
import { HeroSecrets } from "~/features/landing/components/HeroSecrets";
import { seenItems } from "~/features/landing/demo-team";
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
          Someone{" "}
          <span className="whitespace-nowrap">
            <TrailWord>left</TrailWord>.
          </span>{" "}
          Change these four
        </>
      }
      lead="Keep the team's passwords and keys per project. When a person goes, one button ends their access and lists every secret they could see."
      signInHref={signInHref}
      shown={[
        "hub",
        ...(scene.open ? seenItems.map((item) => item.id) : []),
        ...(scene.listed ? ["list"] : []),
      ]}
    >
      <div
        ref={stage}
        data-cut={scene.revoked || undefined}
        className="secrets-stage"
      >
        <div inert className="secrets-person min-w-0">
          <HeroPerson scene={scene} />
        </div>
        <div inert className="secrets-list min-w-0">
          <HeroSecrets scene={scene} />
        </div>
      </div>
      <TrailReplay film={film} again="Revoke it again" />
    </TrailHero>
  );
}
