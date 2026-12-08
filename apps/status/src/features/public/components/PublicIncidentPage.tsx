import { useSuspenseQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { ArrowLeft } from "lucide-react";
import { StatusLabel } from "~/features/incidents/components/StatusLabel";
import { Timeline } from "~/features/incidents/components/Timeline";
import { Markdown } from "~/features/markdown/components/Markdown";
import { PublicFrame } from "~/features/public/components/PublicFrame";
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
      <div className="flex flex-col gap-4">
        <Link
          to="/$slug"
          params={{ slug: data.page.slug }}
          className="text-fg-muted hover:text-fg text-caption inline-flex w-fit items-center gap-1.5"
        >
          <ArrowLeft className="size-3.5" />
          Current status
        </Link>
        <div className="flex flex-col gap-2">
          <h1 className="font-display text-title font-medium tracking-tight">
            {item.title}
          </h1>
          <StatusLabel
            kind={item.kind}
            status={item.status}
            impact={item.impact}
            className="text-sm"
          />
        </div>
        <p className="text-fg-muted text-caption">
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
      <section className="flex flex-col gap-4">
        <h2 className="font-display text-lg font-medium tracking-tight">
          Updates
        </h2>
        <Timeline updates={item.updates} zone={zone} />
      </section>
      {item.postmortem ? (
        <section className="flex flex-col gap-3">
          <h2 className="font-display text-lg font-medium tracking-tight">
            Postmortem
          </h2>
          <div className="rounded-panel bg-surface/70 p-5 sm:p-6">
            <Markdown text={item.postmortem} />
          </div>
        </section>
      ) : null}
    </PublicFrame>
  );
}
