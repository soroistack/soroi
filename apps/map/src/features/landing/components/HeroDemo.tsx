import type { CSSProperties } from "react";
import { useRef } from "react";
import { TrailHero, TrailReplay, TrailWord, useFrames } from "@soroi/ui";
import { DemoMap } from "~/features/landing/components/DemoMap";
import { HeroPanel } from "~/features/landing/components/HeroPanel";
import { HeroRoutes } from "~/features/landing/components/HeroRoutes";
import { MapCredit } from "~/features/landing/components/MapCredit";
import { mapViews, project } from "~/features/landing/demo-map";
import { demoTrips } from "~/features/landing/demo-trips";
import { heroFrames } from "~/features/landing/hero-script";

const start = demoTrips.garden.free.coordinates[0]!;
const { wide, compact } = mapViews.garden;
const [wideX, wideY] = project(wide, start);
const [compactX, compactY] = project(compact, start);
// The thread of the title ends on the start of the route.
const startPlace = {
  "--wide-x": `${(wideX / wide.width) * 100}%`,
  "--wide-y": `${(wideY / wide.height) * 100}%`,
  "--compact-x": `${(compactX / compact.width) * 100}%`,
  "--compact-y": `${(compactY / compact.height) * 100}%`,
} as CSSProperties;

export function HeroDemo() {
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
          The quick way from <TrailWord>here</TrailWord>
        </>
      }
      lead="Routes by car, bike or on foot. In Estonia they go around jams and closed roads."
      signInHref="/"
      signInLabel="Open the map"
      shown={["hub"]}
    >
      <div
        ref={stage}
        role="img"
        aria-label="A route from Kalamaja to the Tallinn Botanic Garden meets a jam on Pirita tee, turns off before it and gets there in 26 minutes"
        className="map-stage"
      >
        <DemoMap
          views={mapViews.garden}
          wideFrom="xl"
          className="map-hero"
          overlay={
            <span data-sheet="hub" className="map-hub" style={startPlace} />
          }
        >
          {(view) => <HeroRoutes view={view} scene={scene} />}
        </DemoMap>
        <div inert className="map-card map-hero-panel">
          <HeroPanel scene={scene} />
        </div>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-x-8">
        <TrailReplay film={film} again="Drive it again" />
        <div className="py-2 sm:text-right">
          <p className="text-fg-muted text-sm">
            A drawn example. The real map does not colour jams. It adds them to
            the time.
          </p>
          <MapCredit className="mt-1 sm:justify-end" />
        </div>
      </div>
    </TrailHero>
  );
}
