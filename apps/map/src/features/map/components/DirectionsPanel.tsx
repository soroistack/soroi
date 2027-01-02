import type { LngLat } from "@soroi/map-nav";
import { useState } from "react";
import { ArrowUpDown, X } from "lucide-react";
import { ModeTabs } from "~/features/map/components/ModeTabs";
import { ParkingPicker } from "~/features/map/components/ParkingPicker";
import { RouteOption } from "~/features/map/components/RouteOption";
import { RouteSkeleton } from "~/features/map/components/RouteSkeleton";
import { RouteSteps } from "~/features/map/components/RouteSteps";
import { StopField } from "~/features/map/components/StopField";
import { TripTime } from "~/features/map/components/TripTime";
import { joinStops, pointRef } from "~/features/map/map-url";
import { useDirections } from "~/features/map/use-directions";
import { useMapSearch } from "~/features/map/use-map-search";
import { TripResults } from "~/features/transit/components/TripResults";

export function DirectionsPanel({
  near,
  locate,
}: {
  near?: LngLat;
  // Asks the browser for the position. Null when the person says no.
  locate: () => Promise<LngLat | null>;
}) {
  const { search, setSearch } = useMapSearch();
  const [showSteps, setShowSteps] = useState(false);
  const [locationError, setLocationError] = useState(false);
  const directions = useDirections();
  const { stops, mode, ready, routes, list, selected, route, lot, walk } =
    directions;

  const setStop = (index: number, ref: string) => {
    const next = [...stops];
    next[index] = ref;
    setSearch({ ...search, dir: joinStops(next), r: undefined });
  };

  return (
    <div className="flex max-h-full flex-col">
      <div className="flex flex-col gap-3 p-4">
        <div className="flex items-center justify-between">
          <h1 className="text-fg text-base font-semibold">Directions</h1>
          <button
            type="button"
            title="Close directions"
            onClick={() => setSearch({})}
            className="text-fg-muted hover:bg-raised flex size-8 cursor-pointer items-center justify-center rounded-lg"
          >
            <X className="size-4" />
          </button>
        </div>
        <ModeTabs
          modes={["car", "transit", "bike", "foot"]}
          value={mode}
          onChange={(next) =>
            setSearch({ ...search, mode: next, r: undefined })
          }
        />
        <div className="flex items-center gap-2">
          <div className="flex min-w-0 flex-1 flex-col gap-2">
            <StopField
              key={`from-${stops[0]}`}
              stopRef={stops[0]!}
              role="from"
              near={near}
              onPick={(ref) => setStop(0, ref)}
              onUseLocation={async () => {
                const here = await locate();
                setLocationError(!here);
                if (here) setStop(0, pointRef(here));
              }}
            />
            <StopField
              key={`to-${stops.at(-1)}`}
              stopRef={stops.at(-1)!}
              role="to"
              near={near}
              onPick={(ref) => setStop(stops.length - 1, ref)}
            />
          </div>
          <button
            type="button"
            title="Swap start and destination"
            onClick={() =>
              setSearch({
                ...search,
                dir: joinStops([...stops].reverse()),
                r: undefined,
              })
            }
            className="text-fg-muted hover:bg-raised flex size-9 cursor-pointer items-center justify-center rounded-lg"
          >
            <ArrowUpDown className="size-4" />
          </button>
        </div>
        {locationError ? (
          <p className="text-danger text-xs">
            The browser did not share your location. Pick a start instead.
          </p>
        ) : null}
        <TripTime search={search} setSearch={setSearch} />
      </div>

      <div className="border-line flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto border-t px-4 pt-3 pb-4">
        {mode === "car" ? (
          <ParkingPicker
            search={search}
            setSearch={setSearch}
            lots={directions.lots.data ?? []}
            loading={ready && directions.lots.isPending}
            chosen={lot}
            walk={walk}
          />
        ) : null}
        {!ready ? (
          <p className="text-fg-muted text-sm">
            Pick a start and a destination.
          </p>
        ) : (mode === "transit" ? directions.trips : routes).isPending ? (
          <RouteSkeleton />
        ) : directions.trip ? (
          <TripResults
            trips={directions.tripList}
            selected={selected}
            onSelect={(r) => setSearch({ ...search, r }, { replace: true })}
          />
        ) : routes.data?.error || !route ? (
          <p className="text-danger text-sm">
            {(mode === "transit" ? directions.trips : routes).data?.error ??
              "No route between these places."}
          </p>
        ) : (
          <div className="flex flex-col gap-2">
            {list.map((option, index) => (
              <RouteOption
                key={index}
                route={option}
                selected={index === selected}
                fastest={index === 0 && list.length > 1}
                walk={walk}
                onSelect={() =>
                  setSearch({ ...search, r: index }, { replace: true })
                }
              />
            ))}
            <button
              type="button"
              onClick={() => setShowSteps(!showSteps)}
              className="bg-raised text-fg hover:bg-raised/70 mt-1 h-10 cursor-pointer rounded-xl px-4 text-sm font-medium"
            >
              {showSteps ? "Hide steps" : "Steps"}
            </button>
            {showSteps ? <RouteSteps route={route} /> : null}
            {showSteps && walk ? (
              <>
                <p className="text-fg-muted pt-2 text-xs font-medium">
                  Walk from the parking lot
                </p>
                <RouteSteps route={walk} />
              </>
            ) : null}
          </div>
        )}
      </div>
    </div>
  );
}
