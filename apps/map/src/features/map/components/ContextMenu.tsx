import type { LngLat } from "@soroi/map-nav";
import { useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { joinStops, pointRef } from "~/features/map/map-url";
import { placeQuery } from "~/features/map/queries";
import { useMapSearch } from "~/features/map/use-map-search";
import { useSaved } from "~/features/saved/use-saved";

// The right-click menu: route from or to the point, or show what is there.
export function ContextMenu({
  position,
  point,
  onClose,
}: {
  position: LngLat;
  point: { x: number; y: number };
  onClose: () => void;
}) {
  const { search, setSearch } = useMapSearch();
  const queryClient = useQueryClient();
  const saved = useSaved();
  const ref = pointRef(position);
  const stops = search.dir ? search.dir.split("~") : ["", ""];

  useEffect(() => {
    const close = (event: KeyboardEvent) => event.key === "Escape" && onClose();
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, [onClose]);

  const saveAs = async (kind: "home" | "work") => {
    const place = await queryClient.fetchQuery(placeQuery(ref));
    saved.save({ kind, ref, name: place?.name ?? "Dropped pin", position });
  };

  const item = (label: string, action: () => void) => (
    <button
      type="button"
      onClick={() => {
        action();
        onClose();
      }}
      className="text-fg hover:bg-raised w-full cursor-pointer rounded-lg px-3 py-2 text-left text-sm"
    >
      {label}
    </button>
  );

  return (
    <div
      style={{ left: point.x, top: point.y }}
      className="bg-surface absolute z-30 w-56 rounded-xl p-1 shadow-xl"
    >
      {item("Directions from here", () =>
        setSearch({
          dir: joinStops([ref, stops.at(-1) ?? ""]),
          mode: search.mode ?? "car",
        }),
      )}
      {item("Directions to here", () =>
        setSearch({
          dir: joinStops([stops[0] ?? "", ref]),
          mode: search.mode ?? "car",
        }),
      )}
      {item("What's here?", () => setSearch({ place: ref }))}
      {saved.places ? (
        <>
          {item("Set as home", () => void saveAs("home"))}
          {item("Set as work", () => void saveAs("work"))}
        </>
      ) : null}
      <p className="text-fg-subtle px-3 py-1.5 text-xs tabular-nums">
        {position[1].toFixed(5)}, {position[0].toFixed(5)}
      </p>
    </div>
  );
}
