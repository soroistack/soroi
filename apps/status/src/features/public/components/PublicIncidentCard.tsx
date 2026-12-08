import type { PublicIncident } from "~/features/public/server/service";
import { Link } from "@tanstack/react-router";
import { ArrowRight } from "lucide-react";
import { StatusLabel } from "~/features/incidents/components/StatusLabel";
import { Markdown } from "~/features/markdown/components/Markdown";
import { dateTime } from "~/features/time/format";

// An open incident or planned maintenance: the latest update in full, a link to the timeline.
export function PublicIncidentCard({
  item,
  slug,
  zone,
}: {
  item: PublicIncident;
  slug: string;
  zone: string;
}) {
  const latest = item.updates[0];
  const tone =
    item.kind === "maintenance"
      ? "bg-state-maint/10"
      : item.impact === "down"
        ? "bg-state-down/10"
        : "bg-state-warn/12";
  return (
    <article className={`rounded-panel flex flex-col gap-3 p-5 sm:p-6 ${tone}`}>
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h3 className="font-medium">{item.title}</h3>
        <StatusLabel
          kind={item.kind}
          status={item.status}
          impact={item.impact}
        />
      </div>
      {item.kind === "maintenance" && item.endsAt ? (
        <p className="text-fg-muted text-caption tabular-nums">
          {dateTime(item.startsAt, zone)} to {dateTime(item.endsAt, zone)}
        </p>
      ) : null}
      {latest ? (
        <div className="flex flex-col gap-1">
          <Markdown text={latest.body} />
          <span className="text-fg-subtle text-caption tabular-nums">
            {dateTime(latest.createdAt, zone)}
          </span>
        </div>
      ) : null}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <span className="text-fg-muted text-caption">
          {item.affected.length > 0
            ? `Affects ${item.affected.join(", ")}`
            : "Affects all systems"}
        </span>
        <Link
          to="/$slug/incidents/$incidentId"
          params={{ slug, incidentId: item.id }}
          className="text-caption hover:text-fg text-fg-muted inline-flex items-center gap-1 font-medium"
        >
          All updates
          <ArrowRight className="size-3.5" />
        </Link>
      </div>
    </article>
  );
}
