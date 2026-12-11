import type { IncidentSummary } from "~/features/incidents/server/service";
import { cn } from "@soroi/ui";
import { Link } from "@tanstack/react-router";
import { StatusLabel } from "~/features/incidents/components/StatusLabel";
import { useZone } from "~/features/session/components/use-zone";
import { dateTime } from "~/features/time/format";

export function IncidentList({ items }: { items: IncidentSummary[] }) {
  const zone = useZone();
  return (
    <ul className="rounded-panel bg-surface/70 flex flex-col p-1.5">
      {items.map((item) => (
        <li key={item.id}>
          <Link
            to="/incidents/$incidentId"
            params={{ incidentId: item.id }}
            className="rounded-control hover:bg-raised/60 grid gap-x-6 gap-y-1 px-4 py-3 transition-colors sm:grid-cols-[minmax(0,1fr)_auto]"
          >
            <span className="flex min-w-0 flex-col gap-1">
              <span className="truncate font-medium">{item.title}</span>
              <span className="text-fg-subtle text-caption truncate">
                {item.monitors.length > 0
                  ? item.monitors.map((monitor) => monitor.name).join(", ")
                  : "All monitors"}
              </span>
            </span>
            <span className={cn("flex flex-col gap-1 sm:items-end")}>
              <StatusLabel
                kind={item.kind}
                status={item.status}
                impact={item.impact}
              />
              <span className="text-fg-subtle text-caption tabular-nums">
                {item.kind === "maintenance" && item.endsAt
                  ? `${dateTime(item.startsAt, zone)} to ${dateTime(item.endsAt, zone)}`
                  : dateTime(item.startsAt, zone)}
                {item.hasPostmortem ? " · Postmortem" : ""}
              </span>
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
