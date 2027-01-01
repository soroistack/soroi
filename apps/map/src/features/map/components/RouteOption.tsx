import type { NavRoute } from "@soroi/map-nav";
import { formatDistance, formatDuration } from "@soroi/map-nav";
import { cn } from "@soroi/ui";
import { useHydrated } from "@tanstack/react-router";
import { clockTime } from "~/features/map/map-url";

export function RouteOption({
  route,
  selected,
  fastest,
  walk,
  onSelect,
}: {
  route: NavRoute;
  selected: boolean;
  fastest: boolean;
  // The walk from the parking lot, added to the trip time.
  walk: NavRoute | null;
  onSelect: () => void;
}) {
  // The server does not know the visitor's time zone, so times show after hydration.
  const hydrated = useHydrated();
  const delay = route.duration - route.durationFreeFlow;
  const total = route.duration + (walk?.duration ?? 0);
  const leave = route.departure;
  const arrive = route.departure ? route.departure + total * 1000 : undefined;
  const via = route.maneuvers
    .filter((m) => m.street)
    .sort((a, b) => b.distance - a.distance)
    .slice(0, 2)
    .map((m) => m.street);
  return (
    <button
      type="button"
      onClick={onSelect}
      className={cn(
        "flex w-full cursor-pointer items-start gap-3 rounded-xl px-3 py-2.5 text-left transition-colors",
        selected ? "bg-accent/15" : "bg-raised/50 hover:bg-raised",
      )}
    >
      <span className="min-w-0 flex-1">
        <span className="text-fg block truncate text-sm">
          {via.length ? `via ${via.join(", ")}` : "Route"}
        </span>
        <span className="text-fg-muted block text-xs">
          {formatDistance(route.distance, "en")}
          {fastest ? " · fastest" : ""}
          {walk ? ` · ${formatDuration(walk.duration, "en")} walk` : ""}
        </span>
        {leave && arrive ? (
          <span
            className={cn(
              "text-fg-muted block text-xs tabular-nums",
              !hydrated && "invisible",
            )}
          >
            Leave {hydrated ? clockTime(leave) : "00:00"} · arrive{" "}
            {hydrated ? clockTime(arrive) : "00:00"}
          </span>
        ) : null}
      </span>
      <span className="shrink-0 text-right">
        <span
          className={cn(
            "block text-sm font-semibold tabular-nums",
            delay >= 300 ? "text-danger" : "text-fg",
          )}
        >
          {formatDuration(total, "en")}
        </span>
        {delay >= 60 ? (
          <span className="text-danger block text-xs tabular-nums">
            +{formatDuration(delay, "en")} traffic
          </span>
        ) : (
          <span className="text-fg-subtle block text-xs">no delays</span>
        )}
      </span>
    </button>
  );
}
