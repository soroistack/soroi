import type { HeroScene } from "~/features/landing/hero-script";
import { cn } from "@soroi/ui";
import {
  demoTrips,
  leavingAt,
  START_NAME,
} from "~/features/landing/demo-trips";
import { HERO_QUERY } from "~/features/landing/hero-script";
import { ModeTabs } from "~/features/map/components/ModeTabs";
import { PlaceRow } from "~/features/map/components/PlaceRow";
import { RouteOption } from "~/features/map/components/RouteOption";

const { results, jammed } = demoTrips.garden;
const field =
  "border-line bg-surface flex h-11 items-center gap-2 rounded-xl border px-3 text-sm";
const nothing = () => undefined;

// The Directions panel of the app, moved by the film.
export function HeroPanel({ scene }: { scene: HeroScene }) {
  const typing = scene.typed > 0 && !scene.picked;
  return (
    <div className="flex flex-col gap-3 p-4">
      <p className="text-fg text-base leading-8 font-semibold">Directions</p>
      <ModeTabs
        modes={["car", "bike", "foot"]}
        value="car"
        onChange={nothing}
      />
      <div className="relative flex flex-col gap-2">
        <p className={field}>
          <span className="border-accent size-3 shrink-0 rounded-full border-2" />
          {START_NAME}
        </p>
        <p className={field}>
          <span className="bg-accent size-3 shrink-0 rounded-full" />
          {scene.picked ? results[0]?.name : HERO_QUERY.slice(0, scene.typed)}
          {scene.typed === 0 ? (
            <span className="text-fg-subtle">Where to?</span>
          ) : null}
          {scene.picked ? null : <span className="trail-caret -ml-2" />}
        </p>
        {typing && scene.typed > 1 ? (
          <div className="border-line bg-surface absolute inset-x-0 top-full z-10 mt-1 rounded-xl border p-1 shadow-xl">
            {results.map((place, index) => (
              <div
                key={place.id}
                className={cn(
                  "rounded-lg transition-colors duration-150",
                  scene.aimed && index === 0 && "bg-raised",
                )}
              >
                <PlaceRow place={place} onClick={nothing} />
              </div>
            ))}
          </div>
        ) : null}
      </div>
      <div className="relative">
        {scene.picked && !scene.planned ? (
          <p className="text-fg-muted absolute text-sm">Finding routes…</p>
        ) : null}
        <div
          className={cn(
            "flex flex-col gap-2 transition-opacity duration-300",
            !scene.planned && "invisible opacity-0",
          )}
        >
          {jammed.map((route, index) => (
            <RouteOption
              key={route.distance}
              route={leavingAt(route)}
              selected={index === 0}
              fastest={index === 0}
              walk={null}
              onSelect={nothing}
            />
          ))}
        </div>
      </div>
    </div>
  );
}
