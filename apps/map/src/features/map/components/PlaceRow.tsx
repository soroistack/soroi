import type { PlaceResult } from "~/features/places/place-result";
import { formatDistance } from "@soroi/map-nav";
import { MapPin } from "lucide-react";
import { kindLabel } from "~/features/places/kind-label";

export function PlaceRow({
  place,
  onClick,
}: {
  place: PlaceResult;
  onClick: () => void;
}) {
  const detail = [
    kindLabel(place.kind),
    place.kind === "address" ? "" : place.address,
    place.area,
  ]
    .filter(Boolean)
    .join(" · ");
  return (
    <button
      type="button"
      onClick={onClick}
      className="hover:bg-raised flex w-full cursor-pointer items-start gap-3 rounded-lg px-3 py-2 text-left"
    >
      <MapPin className="text-fg-subtle mt-0.5 size-4 shrink-0" />
      <span className="min-w-0 flex-1">
        <span className="text-fg block truncate text-sm font-medium">
          {place.name}
        </span>
        <span className="text-fg-muted block truncate text-xs">{detail}</span>
      </span>
      {place.distance !== undefined ? (
        <span className="text-fg-subtle shrink-0 text-xs tabular-nums">
          {formatDistance(place.distance, "en")}
        </span>
      ) : null}
    </button>
  );
}
