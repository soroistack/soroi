import type { MapSearch } from "~/features/map/map-url";
import { useState } from "react";
import { useHydrated } from "@tanstack/react-router";
import { DemoMap } from "~/features/landing/components/DemoMap";
import { ParkingMark } from "~/features/landing/components/ParkingMark";
import { PinMark } from "~/features/landing/components/PinMark";
import { RouteLine } from "~/features/landing/components/RouteLine";
import { linePath, mapViews, project } from "~/features/landing/demo-map";
import { demoTrips, leavingAt } from "~/features/landing/demo-trips";
import { tomorrowAt } from "~/features/landing/tomorrow";
import { ParkingPicker } from "~/features/map/components/ParkingPicker";
import { RouteOption } from "~/features/map/components/RouteOption";
import { TripTime } from "~/features/map/components/TripTime";

const { place, direct, lots, drives, walks } = demoTrips.square;

// Arrive by and Need parking on one trip, with the times worked out as in use-directions.ts.
export function ArriveDemo() {
  const hydrated = useHydrated();
  const [picked, setPicked] = useState<MapSearch>({
    when: "arrive",
    park: true,
  });
  // The visitor's own clock sets the first time, so it appears after hydration.
  const search: MapSearch = {
    ...picked,
    at: picked.at ?? (picked.when && hydrated ? tomorrowAt(18) : undefined),
  };
  const found = lots.findIndex((lot) => lot.id === search.lot);
  const index = Math.max(0, found);
  const lot = search.park ? lots[index]! : null;
  const walk = lot ? walks[index]! : null;
  const routes = lot ? drives[index]! : direct;
  const chosen = Math.min(search.r ?? 0, routes.length - 1);
  const time = search.at ? new Date(search.at).getTime() : Date.now();
  const departure = (duration: number) =>
    search.when === "arrive"
      ? time - ((walk?.duration ?? 0) + duration) * 1000
      : time;

  return (
    <div className="map-demo">
      <DemoMap views={mapViews.square}>
        {(view) => (
          <>
            {routes.map((route, i) =>
              i === chosen ? null : (
                <RouteLine
                  key={i}
                  d={linePath(view, route.coordinates)}
                  other
                />
              ),
            )}
            <RouteLine d={linePath(view, routes[chosen]!.coordinates)} />
            {walk ? (
              <path d={linePath(view, walk.coordinates)} className="map-walk" />
            ) : null}
            {search.park
              ? lots.map((l) => (
                  <ParkingMark
                    key={l.id}
                    at={project(view, l.position)}
                    selected={l.id === lot?.id}
                    onPick={() =>
                      setPicked({ ...search, lot: l.id, r: undefined })
                    }
                  />
                ))
              : null}
            <PinMark at={project(view, place.position)} />
          </>
        )}
      </DemoMap>
      <div className="map-card map-demo-card">
        <p className="text-fg text-sm font-semibold">
          From Nõmme to {place.name}
        </p>
        <TripTime search={search} setSearch={setPicked} />
        <ParkingPicker
          search={search}
          setSearch={setPicked}
          lots={lots}
          loading={false}
          chosen={lot}
          walk={walk}
        />
        <div className="flex flex-col gap-2">
          {routes.map((route, i) => (
            <RouteOption
              key={i}
              route={leavingAt(route, departure(route.duration))}
              selected={i === chosen}
              fastest={i === 0}
              walk={walk}
              onSelect={() => setPicked({ ...search, r: i })}
            />
          ))}
        </div>
      </div>
    </div>
  );
}
