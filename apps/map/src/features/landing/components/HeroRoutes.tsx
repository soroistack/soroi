import type { MapView } from "~/features/landing/demo-map";
import type { HeroScene } from "~/features/landing/hero-script";
import { PinMark } from "~/features/landing/components/PinMark";
import { RouteLine } from "~/features/landing/components/RouteLine";
import { StartMark } from "~/features/landing/components/StartMark";
import { linePath, project } from "~/features/landing/demo-map";
import { demoTrips } from "~/features/landing/demo-trips";

const { free, jammed, jam } = demoTrips.garden;
const [around, ...others] = jammed;

// The usual way runs into the jam, pulls back to the last turn and takes the other way.
export function HeroRoutes({
  view,
  scene,
}: {
  view: MapView;
  scene: HeroScene;
}) {
  if (!around) return null;
  return (
    <>
      {others.map((route) => (
        <RouteLine
          key={route.distance}
          d={linePath(view, route.coordinates)}
          other
          hidden={!scene.planned}
        />
      ))}
      <RouteLine
        d={linePath(view, free.coordinates)}
        shown={scene.usual}
        hidden={scene.around > 0}
        ms={scene.jam ? 700 : 1600}
      />
      <RouteLine
        d={linePath(view, around.coordinates)}
        shown={scene.around}
        ms={scene.around === 1 ? 1800 : 0}
      />
      <path
        d={linePath(view, jam)}
        className="map-jam"
        data-hidden={!scene.jam || undefined}
      />
      <StartMark at={project(view, free.coordinates[0]!)} />
      <PinMark
        at={project(view, free.coordinates.at(-1)!)}
        hidden={!scene.picked}
      />
    </>
  );
}
