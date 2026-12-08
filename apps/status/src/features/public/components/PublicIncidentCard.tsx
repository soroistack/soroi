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
  return (
    <article className="rounded-panel bg-surface flex flex-col gap-3 p-5 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
        <StatusLabel
          kind={item.kind}
          status={item.status}
          impact={item.impact}
        />
        <span className="text-fg-subtle text-caption tabular-nums">
          {item.kind === "maintenance" && item.endsAt
            ? `${dateTime(item.startsAt, zone)} to ${dateTime(item.endsAt, zone)}`
            : latest
              ? dateTime(latest.createdAt, zone)
              : dateTime(item.startsAt, zone)}
        </span>
      </div>
      <h3 className="text-lg font-medium tracking-tight">{item.title}</h3>
      {latest ? (
        <div className="text-fg-muted">
          <Markdown text={latest.body} />
        </div>
      ) : null}
      <div className="text-caption flex flex-wrap items-center justify-between gap-3 pt-1">
        <span className="text-fg-subtle">
          {item.affected.length > 0
            ? `Affects ${item.affected.join(", ")}`
            : "Affects all systems"}
        </span>
        <Link
          to="/$slug/incidents/$incidentId"
          params={{ slug, incidentId: item.id }}
          className="text-fg-muted hover:text-fg group inline-flex items-center gap-1 font-medium transition-colors"
        >
          All updates
          <ArrowRight className="size-3.5 transition-transform group-hover:translate-x-0.5" />
        </Link>
      </div>
    </article>
  );
}
