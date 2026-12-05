import type { NavRoute } from "@soroi/map-nav";
import type { ParkingLot } from "~/features/parking/parking-lot";
import { formatDistance, formatDuration } from "@soroi/map-nav";
import { useState } from "react";
import { cn } from "@soroi/ui";
import {
  parkingDetails,
  parkingTitle,
  walkMinutes,
} from "~/features/parking/parking-lot";
import { useMapSearch } from "~/features/map/use-map-search";

export function ParkingPicker({
  lots,
  loading,
  chosen,
  walk,
}: {
  lots: ParkingLot[];
  loading: boolean;
  chosen: ParkingLot | null;
  walk: NavRoute | null;
}) {
  const { search, setSearch } = useMapSearch();
  const [showAll, setShowAll] = useState(false);
  const chosenIndex = lots.findIndex((lot) => lot.id === chosen?.id);
  const shown = showAll ? lots : lots.slice(0, Math.max(3, chosenIndex + 1));
  return (
    <div className="flex flex-col gap-2">
      <label className="text-fg flex cursor-pointer items-center gap-2 text-sm">
        <input
          type="checkbox"
          checked={Boolean(search.park)}
          onChange={(event) =>
            setSearch({
              ...search,
              park: event.target.checked || undefined,
              lot: undefined,
              r: undefined,
            })
          }
          className="accent-accent size-4 cursor-pointer"
        />
        Need parking
      </label>
      {!search.park ? null : loading ? (
        <p className="text-fg-muted text-xs">Finding parking…</p>
      ) : !lots.length ? (
        <p className="text-fg-muted text-xs">
          No public parking within 1.2 km. The route goes to the destination.
        </p>
      ) : (
        <div className="flex flex-col gap-1">
          {shown.map((lot) => {
            const selected = lot.id === chosen?.id;
            const minutes =
              selected && walk
                ? formatDuration(walk.duration, "en")
                : `${walkMinutes(lot.distance)} min`;
            return (
              <button
                key={lot.id}
                type="button"
                onClick={() =>
                  setSearch(
                    { ...search, lot: lot.id, r: undefined },
                    { replace: true },
                  )
                }
                className={cn(
                  "flex w-full cursor-pointer items-center gap-3 rounded-lg px-3 py-2 text-left",
                  selected ? "bg-accent/15" : "bg-raised/50 hover:bg-raised",
                )}
              >
                <span className="bg-parking text-parking-ink flex size-6 shrink-0 items-center justify-center rounded-md text-xs font-semibold">
                  P
                </span>
                <span className="min-w-0 flex-1">
                  <span className="text-fg block truncate text-sm">
                    {parkingTitle(lot)}
                  </span>
                  <span className="text-fg-muted block truncate text-xs">
                    {parkingDetails(lot) || "No details"}
                  </span>
                </span>
                <span className="shrink-0 text-right text-xs tabular-nums">
                  <span className="text-fg block">{minutes} walk</span>
                  <span className="text-fg-subtle block">
                    {formatDistance(lot.distance, "en")}
                  </span>
                </span>
              </button>
            );
          })}
          {shown.length < lots.length ? (
            <button
              type="button"
              onClick={() => setShowAll(true)}
              className="text-accent cursor-pointer self-start px-1 py-1 text-xs font-medium"
            >
              {lots.length - shown.length} more lots
            </button>
          ) : null}
        </div>
      )}
    </div>
  );
}
