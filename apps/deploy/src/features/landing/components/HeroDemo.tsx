import type { HeroScene } from "~/features/landing/hero-script";
import type { ResourceStatus } from "~/ui/resource-status";
import { useRef } from "react";
import { TrailHero, TrailReplay, TrailWord, useFrames } from "@soroi/ui";
import { FarmShop } from "~/features/landing/components/FarmShop";
import { HeroRoute } from "~/features/landing/components/HeroRoute";
import { HeroSheet } from "~/features/landing/components/HeroSheet";
import { VersionCard } from "~/features/landing/components/VersionCard";
import { cheese, saturdays } from "~/features/landing/demo-deploys";
import { heroFrames } from "~/features/landing/hero-script";

interface View {
  dot: ResourceStatus;
  label: string;
}

const OLD: Record<HeroScene["old"], View> = {
  serving: { dot: "running", label: "Serves visitors" },
  stopping: { dot: "stopping", label: "Stopping" },
  kept: { dot: "off", label: "Kept for a rollback" },
};

function newView({ version, switched }: HeroScene): View {
  if (switched) return { dot: "running", label: "Serves visitors" };
  if (version === "healthy") return { dot: "running", label: "Healthy" };
  return { dot: "starting", label: "Health check" };
}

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
          Go ahead, <TrailWord>push</TrailWord> on Friday
        </>
      }
      lead="Soroi Deploy builds your app from Git on your own server. The old version serves until the new one is healthy. Open to invited workspaces for now."
      signInHref={signInHref}
      shown={scene.version ? ["hub", "version"] : ["hub"]}
    >
      <div
        ref={stage}
        role="img"
        aria-label="A push is built and passes its health check while visitors shop on the old version. Then the domain moves to the new version and the old one stops."
      >
        <div inert className="deploy-stage">
          <HeroSheet scene={scene} />
          <div className="deploy-versions">
            <div className="rounded-panel bg-raised/50 relative">
              <p className="text-fg-subtle p-4 text-sm sm:px-5">
                The new version starts here
              </p>
              <div
                data-sheet="version"
                data-out={scene.version ? true : undefined}
                className="trail-sheet deploy-version"
              >
                <VersionCard
                  number={cheese.number}
                  title={cheese.commitMessage ?? ""}
                  {...newView(scene)}
                  answer={scene.version === "healthy" ? "200" : "…"}
                  className="bg-surface-solid shadow-menu h-full"
                />
              </div>
            </div>
            <VersionCard
              number={saturdays.number}
              title={saturdays.commitMessage ?? ""}
              {...OLD[scene.old]}
              answer={scene.old === "serving" ? "200" : undefined}
              className="deploy-old bg-surface-solid shadow-menu"
            />
          </div>
          <HeroRoute switched={scene.switched} busy={film.playing} />
          <FarmShop scene={scene} />
        </div>
      </div>
      <TrailReplay film={film} again="Push again" />
    </TrailHero>
  );
}
