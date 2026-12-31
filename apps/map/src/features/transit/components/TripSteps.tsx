import type { TransitTrip } from "~/features/transit/trip";
import { formatDistance, formatDuration } from "@soroi/map-nav";
import { Footprints } from "lucide-react";
import { clockTime } from "~/features/map/map-url";
import { LineBadge } from "~/features/transit/components/LineBadge";

export function TripSteps({ trip }: { trip: TransitTrip }) {
  return (
    <ol className="flex flex-col gap-4 px-3 py-4 text-sm">
      {trip.legs.map((leg, index) => (
        <li key={index} className="flex gap-3">
          <span className="text-fg-muted w-10 shrink-0 tabular-nums">
            {clockTime(leg.departure)}
          </span>
          {leg.kind === "walk" ? (
            <span className="flex min-w-0 flex-col gap-0.5">
              <span className="text-fg flex items-center gap-1.5">
                <Footprints className="text-fg-muted size-4 shrink-0" />
                Walk to {leg.to ?? "the destination"}
              </span>
              <span className="text-fg-muted text-xs">
                {formatDuration((leg.arrival - leg.departure) / 1000, "en")},{" "}
                {formatDistance(leg.metres, "en")}
              </span>
            </span>
          ) : (
            <span className="flex min-w-0 flex-col items-start gap-1">
              <span className="text-fg font-medium">{leg.from}</span>
              <span className="text-fg-muted flex flex-wrap items-center gap-1.5 text-xs">
                <LineBadge leg={leg} />
                to {leg.headsign}
              </span>
              <span className="text-fg-muted text-xs tabular-nums">
                {leg.stops === 1 ? "1 stop" : `${leg.stops} stops`}, off at{" "}
                {clockTime(leg.arrival)}
              </span>
              <span className="text-fg font-medium">{leg.to}</span>
            </span>
          )}
        </li>
      ))}
    </ol>
  );
}
