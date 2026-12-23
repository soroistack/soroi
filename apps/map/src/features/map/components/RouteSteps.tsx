import type { NavRoute } from "@soroi/map-nav";
import { formatDistance, maneuverText } from "@soroi/map-nav";
import { ManeuverIcon } from "~/features/map/components/ManeuverIcon";

export function RouteSteps({ route }: { route: NavRoute }) {
  return (
    <ol className="flex flex-col">
      {route.maneuvers.map((m, index) => (
        <li
          key={index}
          className="border-line flex items-start gap-3 border-b py-2.5 last:border-0"
        >
          <ManeuverIcon
            type={m.type}
            className="text-fg-muted mt-0.5 size-4 shrink-0"
          />
          <span className="text-fg min-w-0 flex-1 text-sm">
            {maneuverText(m, "en")}
          </span>
          {m.distance > 0 ? (
            <span className="text-fg-subtle shrink-0 text-xs tabular-nums">
              {formatDistance(m.distance, "en")}
            </span>
          ) : null}
        </li>
      ))}
    </ol>
  );
}
