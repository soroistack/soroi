import { cn } from "@soroi/ui";
import { useSuspenseQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { DayBars } from "~/features/history/components/DayBars";
import { formatUptime } from "~/features/history/days";
import { STATUS_LABELS } from "~/features/incidents/statuses";
import {
  STATE_RING,
  STATE_TEXT,
} from "~/features/monitors/components/state-colors";
import { StateDot } from "~/features/monitors/components/StateMark";
import { STATE_LABELS } from "~/features/monitors/states";
import {
  PublicFrame,
  PublicSection,
} from "~/features/public/components/PublicFrame";
import { PublicIncidentCard } from "~/features/public/components/PublicIncidentCard";
import { useZone } from "~/features/session/components/use-zone";
import { clock, shortDate, zoneLabel } from "~/features/time/format";
import { useTRPC } from "~/platform/trpc-client";

const REFRESH_MS = 60_000;

export function PublicStatusPage({ slug }: { slug: string }) {
  const trpc = useTRPC();
  const zone = useZone();
  const { data, dataUpdatedAt } = useSuspenseQuery({
    ...trpc.public.page.queryOptions({ slug }),
    refetchInterval: REFRESH_MS,
  });
  const summary = data.summary;
  const measured = data.monitors.flatMap((item) =>
    item.uptime === null ? [] : [item.uptime],
  );
  const uptime =
    measured.length > 0
      ? measured.reduce((sum, value) => sum + value, 0) / measured.length
      : null;
  const systems =
    data.monitors.length === 1 ? "1 system" : `${data.monitors.length} systems`;

  return (
    <PublicFrame
      title={data.title}
      slug={data.slug}
      preview={data.preview}
      aside={`Updated ${clock(new Date(dataUpdatedAt), zone)} ${zoneLabel(zone)}`}
    >
      <section className="flex flex-col gap-5 px-1">
        <StateDot
          state={summary.state}
          className={cn("size-3 ring-6", STATE_RING[summary.state])}
        />
        <div className="flex flex-col gap-2">
          <h1 className="font-display text-3xl font-medium tracking-tight sm:text-4xl">
            {summary.text}
          </h1>
          <p className="text-fg-muted">
            {uptime === null
              ? systems
              : `${systems}, ${formatUptime(uptime)} uptime in the last 90 days`}
          </p>
        </div>
      </section>

      {data.open.length > 0 ? (
        <PublicSection title="Now">
          {data.open.map((item) => (
            <PublicIncidentCard
              key={item.id}
              item={item}
              slug={data.slug}
              zone={zone}
            />
          ))}
        </PublicSection>
      ) : null}

      <PublicSection title="Systems" aside="Last 90 days">
        {data.monitors.length === 0 ? (
          <p className="text-fg-muted px-1">No systems on this page yet.</p>
        ) : (
          <ul className="rounded-panel bg-surface flex flex-col gap-2 px-5 py-3 sm:px-6">
            {data.monitors.map((item) => (
              <li key={item.id} className="flex flex-col gap-3 py-3">
                <div className="flex items-baseline justify-between gap-4">
                  <span className="flex min-w-0 items-baseline gap-3">
                    <span className="truncate font-medium">{item.label}</span>
                    {item.state !== "operational" ? (
                      <span
                        className={cn(
                          "text-caption shrink-0 font-medium",
                          STATE_TEXT[item.state],
                        )}
                      >
                        {STATE_LABELS[item.state]}
                      </span>
                    ) : null}
                  </span>
                  <span className="text-fg-muted text-caption shrink-0 tabular-nums">
                    {formatUptime(item.uptime)}
                  </span>
                </div>
                <DayBars bars={item.bars} />
              </li>
            ))}
          </ul>
        )}
      </PublicSection>

      {data.upcoming.length > 0 ? (
        <PublicSection title="Planned maintenance">
          {data.upcoming.map((item) => (
            <PublicIncidentCard
              key={item.id}
              item={item}
              slug={data.slug}
              zone={zone}
            />
          ))}
        </PublicSection>
      ) : null}

      <PublicSection title="Past incidents" aside="Last 14 days">
        {data.past.length === 0 ? (
          <p className="text-fg-muted px-1">No incidents.</p>
        ) : (
          <ul className="-mx-2 flex flex-col">
            {data.past.map((item) => (
              <li key={item.id}>
                <Link
                  to="/$slug/incidents/$incidentId"
                  params={{ slug: data.slug, incidentId: item.id }}
                  className="rounded-control hover:bg-surface grid grid-cols-[4rem_minmax(0,1fr)_auto] items-baseline gap-x-4 px-3 py-2.5 transition-colors"
                >
                  <span className="text-fg-subtle text-caption tabular-nums">
                    {shortDate(item.startsAt, zone)}
                  </span>
                  <span className="min-w-0 truncate">{item.title}</span>
                  <span className="text-fg-subtle text-caption">
                    {STATUS_LABELS[item.status]}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </PublicSection>
    </PublicFrame>
  );
}
