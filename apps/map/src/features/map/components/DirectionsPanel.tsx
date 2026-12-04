import type { LngLat, NavRoute } from "@soroi/map-nav";
import { useState } from "react";
import { ArrowUpDown, Play, X } from "lucide-react";
import { ModeTabs } from "~/features/map/components/ModeTabs";
import { RouteOption } from "~/features/map/components/RouteOption";
import { RouteSteps } from "~/features/map/components/RouteSteps";
import { StopField } from "~/features/map/components/StopField";
import { joinStops, pointRef } from "~/features/map/map-url";
import { useDirections } from "~/features/map/use-directions";
import { useMapSearch } from "~/features/map/use-map-search";

export function DirectionsPanel({
  near,
  locate,
  onStart,
}: {
  near?: LngLat;
  // Asks the browser for the position. Null when the person says no.
  locate: () => Promise<LngLat | null>;
  onStart: (route: NavRoute) => void;
}) {
  const { search, setSearch } = useMapSearch();
  const [showSteps, setShowSteps] = useState(false);
  const [locationError, setLocationError] = useState(false);
  const { stops, mode, ready, routes, list, selected, route } = useDirections();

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
              onPick={(place) => setStop(0, place.id)}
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
              onPick={(place) => setStop(stops.length - 1, place.id)}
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
      </div>

      <div className="border-line min-h-0 flex-1 overflow-y-auto border-t px-4 pt-3 pb-4">
        {!ready ? (
          <p className="text-fg-muted text-sm">
            Pick a start and a destination.
          </p>
        ) : routes.isPending ? (
          <p className="text-fg-muted text-sm">Finding routes…</p>
        ) : routes.data?.error || !route ? (
          <p className="text-danger text-sm">
            {routes.data?.error ?? "No route between these places."}
          </p>
        ) : (
          <div className="flex flex-col gap-2">
            {list.map((option, index) => (
              <RouteOption
                key={index}
                route={option}
                selected={index === selected}
                fastest={index === 0 && list.length > 1}
                onSelect={() =>
                  setSearch({ ...search, r: index }, { replace: true })
                }
              />
            ))}
            <div className="mt-1 flex gap-2">
              <button
                type="button"
                onClick={() => onStart(route)}
                className="bg-accent text-accent-ink flex h-10 flex-1 cursor-pointer items-center justify-center gap-2 rounded-xl text-sm font-medium shadow-md active:scale-97"
              >
                <Play className="size-4" />
                Preview drive
              </button>
              <button
                type="button"
                onClick={() => setShowSteps(!showSteps)}
                className="border-line-strong text-fg hover:bg-raised h-10 cursor-pointer rounded-xl border px-4 text-sm font-medium"
              >
                {showSteps ? "Hide steps" : "Steps"}
              </button>
            </div>
            {showSteps ? <RouteSteps route={route} /> : null}
          </div>
        )}
      </div>
    </div>
  );
}
