import { useSuspenseQuery } from "@tanstack/react-query";
import { Navigation, X } from "lucide-react";
import { CopyAddress } from "~/features/map/components/CopyAddress";
import { joinStops } from "~/features/map/map-url";
import { placeQuery } from "~/features/map/queries";
import { useMapSearch } from "~/features/map/use-map-search";
import { kindLabel } from "~/features/places/kind-label";
import { SaveButtons } from "~/features/saved/components/SaveButtons";

export function PlaceCard({ placeRef }: { placeRef: string }) {
  const { search, setSearch } = useMapSearch();
  const { data: place } = useSuspenseQuery(placeQuery(placeRef));
  if (!place) {
    return (
      <div className="text-fg-muted p-4 text-sm">
        This place is no longer on the map.{" "}
        <button
          type="button"
          className="text-accent cursor-pointer"
          onClick={() => setSearch({})}
        >
          Back to search
        </button>
      </div>
    );
  }
  const where = [
    place.kind === "address" || place.kind === "point" ? "" : place.address,
    place.area,
  ]
    .filter(Boolean)
    .join(", ");
  const postal =
    place.postal ??
    (place.address && [place.address, place.area].filter(Boolean).join(", "));
  return (
    <div className="flex flex-col gap-4 p-4">
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <h1 className="text-fg text-lg leading-tight font-semibold">
            {place.name}
          </h1>
          <p className="text-fg-muted mt-1 text-sm">
            {[kindLabel(place.kind), where].filter(Boolean).join(" · ")}
          </p>
        </div>
        <button
          type="button"
          title="Close"
          onClick={() => setSearch({ q: search.q })}
          className="text-fg-muted hover:bg-raised flex size-8 cursor-pointer items-center justify-center rounded-lg"
        >
          <X className="size-4" />
        </button>
      </div>
      {postal ? <CopyAddress key={postal} address={postal} /> : null}
      <button
        type="button"
        onClick={() =>
          setSearch({
            dir: joinStops(["", place.id]),
            mode: search.mode ?? "car",
          })
        }
        className="bg-accent text-accent-ink flex h-10 cursor-pointer items-center justify-center gap-2 rounded-xl text-sm font-medium shadow-md active:scale-97"
      >
        <Navigation className="size-4" />
        Directions
      </button>
      <SaveButtons
        placeRef={place.id}
        name={place.name}
        position={place.position}
      />
      <p className="text-fg-subtle text-xs tabular-nums">
        {place.position[1].toFixed(5)}, {place.position[0].toFixed(5)}
      </p>
    </div>
  );
}
