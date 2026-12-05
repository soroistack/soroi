import type { PlaceResult } from "~/features/places/place-result";
import { formatDistance } from "@soroi/map-nav";
import { useEffect, useRef } from "react";
import { cn } from "@soroi/ui";
import { MapPin } from "lucide-react";
import { kindLabel } from "~/features/places/kind-label";

export function PlaceRow({
  place,
  active = false,
  onHover,
  onClick,
}: {
  place: PlaceResult;
  // The row the arrow keys point at.
  active?: boolean;
  onHover?: () => void;
  onClick: () => void;
}) {
  const ref = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (active) ref.current?.scrollIntoView({ block: "nearest" });
  }, [active]);
  const detail = [
    kindLabel(place.kind),
    place.kind === "address" ? "" : place.address,
    place.area,
  ]
    .filter(Boolean)
    .join(" · ");
  return (
    <button
      ref={ref}
      type="button"
      role="option"
      aria-selected={active}
      onClick={onClick}
      onMouseMove={onHover}
      className={cn(
        "flex w-full cursor-pointer items-start gap-3 rounded-lg px-3 py-2 text-left",
        active && "bg-raised",
      )}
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
