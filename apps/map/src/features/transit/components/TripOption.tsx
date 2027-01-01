import type { TransitTrip } from "~/features/transit/trip";
import { Fragment } from "react";
import { formatDuration } from "@soroi/map-nav";
import { cn } from "@soroi/ui";
import { ChevronRight, Footprints } from "lucide-react";
import { clockTime } from "~/features/map/map-url";
import { LineBadge } from "~/features/transit/components/LineBadge";

const minutes = (ms: number) => Math.max(1, Math.round(ms / 60_000));

export function TripOption({
  trip,
  selected,
  onSelect,
}: {
  trip: TransitTrip;
  selected: boolean;
  onSelect: () => void;
}) {
  const board = trip.legs.find((leg) => leg.kind === "ride")!;
  return (
    <button
      type="button"
      onClick={onSelect}
      className={cn(
        "flex w-full cursor-pointer flex-col gap-1.5 rounded-xl px-3 py-2.5 text-left transition-colors",
        selected ? "bg-accent/15" : "bg-raised/50 hover:bg-raised",
      )}
    >
      <span className="text-fg flex w-full items-baseline justify-between gap-3 text-sm font-semibold tabular-nums">
        <span>
          {clockTime(trip.departure)} to {clockTime(trip.arrival)}
        </span>
        <span>
          {formatDuration((trip.arrival - trip.departure) / 1000, "en")}
        </span>
      </span>
      <span className="text-fg-muted flex flex-wrap items-center gap-1 text-xs">
        {trip.legs.map((leg, index) => (
          <Fragment key={index}>
            {index > 0 ? <ChevronRight className="size-3" /> : null}
            {leg.kind === "ride" ? (
              <LineBadge leg={leg} />
            ) : (
              <span className="inline-flex items-center gap-0.5 tabular-nums">
                <Footprints aria-label="Walk" className="size-3.5" />
                {minutes(leg.arrival - leg.departure)}
              </span>
            )}
          </Fragment>
        ))}
      </span>
      <span className="text-fg-muted text-xs tabular-nums">
        {clockTime(board.departure)} from {board.from}
      </span>
    </button>
  );
}
