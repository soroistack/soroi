import type { LngLat } from "@soroi/map-nav";
import { Suspense } from "react";
import { DirectionsPanel } from "~/features/map/components/DirectionsPanel";
import { PlaceCard } from "~/features/map/components/PlaceCard";
import { SearchPanel } from "~/features/map/components/SearchPanel";
import { useMapSearch } from "~/features/map/use-map-search";
import { SavedPlaces } from "~/features/saved/components/SavedPlaces";

// The floating card: search, a place, or directions.
// On phones it sits at the bottom, on wide screens at the top left.
export function MapPanel({
  near,
  locate,
}: {
  near?: LngLat;
  locate: () => Promise<LngLat | null>;
}) {
  const { search } = useMapSearch();
  const card =
    "bg-surface/95 pointer-events-auto rounded-2xl shadow-xl backdrop-blur-xl";
  return (
    <div className="pointer-events-none absolute inset-x-2 bottom-2 z-10 flex flex-col gap-2 sm:top-3 sm:right-auto sm:bottom-3 sm:left-3 sm:w-96">
      {search.dir !== undefined ? (
        <div className={`${card} flex max-h-96 min-h-0 flex-col sm:max-h-full`}>
          <DirectionsPanel near={near} locate={locate} />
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
          ) : (
            <div className="pointer-events-auto">
              <SavedPlaces />
            </div>
          )}
        </>
      )}
    </div>
  );
}
