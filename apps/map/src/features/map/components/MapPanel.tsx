import type { LngLat, NavRoute } from "@soroi/map-nav";
import type { RoadEvent } from "~/features/traffic/road-event";
import { Suspense } from "react";
import { DirectionsPanel } from "~/features/map/components/DirectionsPanel";
import { EventCard } from "~/features/map/components/EventCard";
import { PlaceCard } from "~/features/map/components/PlaceCard";
import { SearchPanel } from "~/features/map/components/SearchPanel";
import { useMapSearch } from "~/features/map/use-map-search";

// The floating card: search, a place, directions, or a road event someone clicked.
// On phones it sits at the bottom, on wide screens at the top left.
export function MapPanel({
  near,
  event,
  onCloseEvent,
  locate,
  onStart,
}: {
  near?: LngLat;
  event: RoadEvent | null;
  onCloseEvent: () => void;
  locate: () => Promise<LngLat | null>;
  onStart: (route: NavRoute) => void;
}) {
  const { search } = useMapSearch();
  const card =
    "border-line bg-surface/95 pointer-events-auto rounded-2xl border shadow-xl backdrop-blur-xl";
  return (
    <div className="pointer-events-none absolute inset-x-2 bottom-2 z-10 flex flex-col gap-2 sm:top-3 sm:right-auto sm:bottom-3 sm:left-3 sm:w-96">
      {search.dir !== undefined ? (
        <div
          className={`${card} flex max-h-96 min-h-0 flex-col overflow-hidden sm:max-h-full`}
        >
          <DirectionsPanel near={near} locate={locate} onStart={onStart} />
        </div>
      ) : (
        <>
          <div className="pointer-events-auto">
            <SearchPanel near={near} />
          </div>
          {search.place ? (
            <div className={card}>
              <Suspense
                fallback={<p className="text-fg-muted p-4 text-sm">Loading…</p>}
              >
                <PlaceCard placeRef={search.place} />
              </Suspense>
            </div>
          ) : null}
        </>
      )}
      {event ? (
        <div className={card}>
          <EventCard event={event} onClose={onCloseEvent} />
        </div>
      ) : null}
    </div>
  );
}
