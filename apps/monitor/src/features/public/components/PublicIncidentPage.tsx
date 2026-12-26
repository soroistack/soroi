import { useSuspenseQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { ArrowLeft } from "lucide-react";
import { StatusLabel } from "~/features/incidents/components/StatusLabel";
import { Timeline } from "~/features/incidents/components/Timeline";
import { Markdown } from "~/features/markdown/components/Markdown";
import {
  PublicFrame,
  PublicSection,
} from "~/features/public/components/PublicFrame";
import { useZone } from "~/features/session/components/use-zone";
import { dateTime, duration, zoneLabel } from "~/features/time/format";
import { useTRPC } from "~/platform/trpc-client";

export function PublicIncidentPage({
  slug,
  incidentId,
}: {
  slug: string;
  incidentId: string;
}) {
  const trpc = useTRPC();
  const zone = useZone();
  const { data } = useSuspenseQuery(
    trpc.public.incident.queryOptions({ slug, id: incidentId }),
  );
  const item = data.incident;
  const maintenance = item.kind === "maintenance";
  return (
    <PublicFrame
      title={data.page.title}
      slug={data.page.slug}
      preview={data.page.preview}
    >
      <div className="flex flex-col gap-5 px-1">
        <Link
          to="/$slug"
          params={{ slug: data.page.slug }}
          className="text-fg-muted hover:text-fg text-caption inline-flex w-fit items-center gap-1.5"
        >
          <ArrowLeft className="size-3.5" />
          Current status
        </Link>
        <div className="flex flex-col gap-3">
          <StatusLabel
            kind={item.kind}
            status={item.status}
            impact={item.impact}
          />
          <h1 className="font-display text-3xl font-medium tracking-tight">
            {item.title}
          </h1>
        </div>
        <p className="text-fg-muted">
          {maintenance && item.endsAt
            ? `Planned for ${dateTime(item.startsAt, zone)} to ${dateTime(item.endsAt, zone)} ${zoneLabel(zone)}.`
            : item.resolvedAt
              ? `${dateTime(item.startsAt, zone)} to ${dateTime(item.resolvedAt, zone)} ${zoneLabel(zone)}, ${duration(item.startsAt, item.resolvedAt)}.`
              : `Since ${dateTime(item.startsAt, zone)} ${zoneLabel(zone)}.`}{" "}
          {item.affected.length > 0
            ? `Affects ${item.affected.join(", ")}.`
            : "Affects all systems."}
        </p>
      </div>
      <PublicSection title="Updates">
        <div className="rounded-panel bg-surface px-5 py-5 sm:px-6">
          <Timeline updates={item.updates} zone={zone} />
        </div>
      </PublicSection>
      {item.postmortem ? (
        <PublicSection title="Postmortem">
          <div className="rounded-panel bg-surface p-5 sm:p-6">
            <Markdown text={item.postmortem} />
          </div>
        </PublicSection>
      ) : null}
    </PublicFrame>
  );
}
