import type { MarkerGroup } from "~/ui/chart-marker-layout";
import { MARKER_TONES } from "~/ui/chart-marker-tones";
import { cn } from "~/ui/class-names";
import { Tooltip } from "~/ui/Tooltip";

// One marker group's label in the lane above the plot. The box is only as wide as the room up
// to the next line, so labels never overlap. The tooltip lists every deploy in the group.
export function ChartMarkerLabel({
  group,
  span,
}: {
  group: MarkerGroup;
  span: number;
}) {
  const tones = MARKER_TONES[group.tone];
  const left = group.side === "right" ? group.x : group.x - group.room;
  const name = group.markers.map((marker) => marker.label).join(", ");
  const list = (
    <ul className="flex flex-col gap-0.5">
      {group.markers.map((marker) => (
        <li
          key={marker.id}
          className={cn("font-mono", marker.tone === "danger" && "text-danger")}
        >
          {marker.label}
        </li>
      ))}
    </ul>
  );

  return (
    <div
      className="pointer-events-none absolute inset-y-0"
      style={{
        left: `${(left / span) * 100}%`,
        width: `${(group.room / span) * 100}%`,
      }}
    >
      <span
        className={cn(
          "absolute inset-y-0 w-px",
          group.side === "right" ? "left-0" : "right-0",
          tones.line,
        )}
      />
      <Tooltip content={list}>
        <button
          type="button"
          aria-label={name}
          className={cn(
            "rounded-chip focus-visible:outline-ion pointer-events-auto absolute inset-y-0 cursor-default outline-none focus-visible:outline-2 focus-visible:-outline-offset-2",
            group.side === "right" ? "left-0" : "right-0",
            group.text === null
              ? cn(
                  "w-3",
                  group.side === "right"
                    ? "-translate-x-1/2"
                    : "translate-x-1/2",
                )
              : "max-w-full truncate px-1.5 font-mono text-xs leading-5 whitespace-nowrap",
            tones.label,
          )}
        >
          {group.text}
        </button>
      </Tooltip>
    </div>
  );
}
