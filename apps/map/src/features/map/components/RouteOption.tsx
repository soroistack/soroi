import type { NavRoute } from "@soroi/map-nav";
import { formatDistance, formatDuration } from "@soroi/map-nav";
import { cn } from "@soroi/ui";

export function RouteOption({
  route,
  selected,
  fastest,
  onSelect,
}: {
  route: NavRoute;
  selected: boolean;
  fastest: boolean;
  onSelect: () => void;
}) {
  const delay = route.duration - route.durationFreeFlow;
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
        "flex w-full cursor-pointer items-start gap-3 rounded-xl border px-3 py-2.5 text-left transition-colors",
        selected
          ? "border-accent/60 bg-accent/8"
          : "border-line hover:bg-raised",
      )}
    >
      <span className="min-w-0 flex-1">
        <span className="text-fg block truncate text-sm">
          {via.length ? `via ${via.join(", ")}` : "Route"}
        </span>
        <span className="text-fg-muted block text-xs">
          {formatDistance(route.distance, "en")}
          {fastest ? " · fastest" : ""}
        </span>
      </span>
      <span className="shrink-0 text-right">
        <span
          className={cn(
            "block text-sm font-semibold tabular-nums",
            delay >= 300 ? "text-danger" : "text-fg",
          )}
        >
          {formatDuration(route.duration, "en")}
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
