import { cn } from "@soroi/ui";
import { useSuspenseQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { DayBars } from "~/features/history/components/DayBars";
import { formatUptime } from "~/features/history/days";
import { StatusLabel } from "~/features/incidents/components/StatusLabel";
import { STATE_TEXT } from "~/features/monitors/components/state-colors";
import { StateDot } from "~/features/monitors/components/StateMark";
import { STATE_LABELS } from "~/features/monitors/states";
import { PublicFrame } from "~/features/public/components/PublicFrame";
import { PublicIncidentCard } from "~/features/public/components/PublicIncidentCard";
import { useZone } from "~/features/session/components/use-zone";
import { dateTime, zoneLabel } from "~/features/time/format";
import { useTRPC } from "~/platform/trpc-client";

const REFRESH_MS = 60_000;

const SUMMARY_TONE = {
  operational: "bg-state-ok/12",
  degraded: "bg-state-warn/14",
  down: "bg-state-down/12",
  maintenance: "bg-state-maint/12",
} as const;

export function PublicStatusPage({ slug }: { slug: string }) {
  const trpc = useTRPC();
  const zone = useZone();
  const { data, dataUpdatedAt } = useSuspenseQuery({
    ...trpc.public.page.queryOptions({ slug }),
    refetchInterval: REFRESH_MS,
  });
  const summary = data.summary;

  return (
    <PublicFrame title={data.title} slug={data.slug} preview={data.preview}>
      <section
        className={cn(
          "rounded-panel flex items-center gap-4 px-5 py-6 sm:px-7",
          SUMMARY_TONE[summary.state],
        )}
      >
        <StateDot state={summary.state} className="size-3.5" />
        <div className="flex min-w-0 flex-col">
          <h1 className="font-display text-xl font-medium tracking-tight sm:text-2xl">
            {summary.text}
          </h1>
          <span className="text-fg-muted text-caption tabular-nums">
            Checked {dateTime(new Date(dataUpdatedAt), zone)} {zoneLabel(zone)}
          </span>
        </div>
      </section>

      {data.open.length > 0 ? (
        <section className="flex flex-col gap-3">
          <h2 className="font-display text-lg font-medium tracking-tight">
            Now
          </h2>
          {data.open.map((item) => (
            <PublicIncidentCard
              key={item.id}
              item={item}
              slug={data.slug}
              zone={zone}
            />
          ))}
        </section>
      ) : null}

      {data.upcoming.length > 0 ? (
        <section className="flex flex-col gap-3">
          <h2 className="font-display text-lg font-medium tracking-tight">
            Planned maintenance
          </h2>
          {data.upcoming.map((item) => (
            <PublicIncidentCard
              key={item.id}
              item={item}
              slug={data.slug}
              zone={zone}
            />
          ))}
        </section>
      ) : null}

      <section className="flex flex-col gap-3">
        <div className="flex items-baseline justify-between gap-4">
          <h2 className="font-display text-lg font-medium tracking-tight">
            Systems
          </h2>
          <span className="text-fg-subtle text-caption">
            Uptime, last 90 days
          </span>
        </div>
        {data.monitors.length === 0 ? (
          <p className="text-fg-muted">No systems on this page yet.</p>
        ) : (
          <ul className="rounded-panel bg-surface/70 flex flex-col gap-1 p-2">
            {data.monitors.map((item) => (
              <li
                key={item.id}
                className="flex flex-col gap-3 px-3 py-4 sm:px-4"
              >
                <div className="flex items-baseline justify-between gap-4">
                  <span className="min-w-0 truncate font-medium">
                    {item.label}
                  </span>
                  <span className="flex shrink-0 items-baseline gap-3">
                    <span className="text-fg-muted text-caption tabular-nums">
                      {formatUptime(item.uptime)}
                    </span>
                    <span
                      className={cn(
                        "text-caption font-medium",
                        STATE_TEXT[item.state],
                      )}
                    >
                      {STATE_LABELS[item.state]}
                    </span>
                  </span>
                </div>
                <DayBars bars={item.bars} labels />
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="font-display text-lg font-medium tracking-tight">
          Past incidents
        </h2>
        {data.past.length === 0 ? (
          <p className="text-fg-muted">No incidents in the last 14 days.</p>
        ) : (
          <ul className="flex flex-col gap-1">
            {data.past.map((item) => (
              <li key={item.id}>
                <Link
                  to="/$slug/incidents/$incidentId"
                  params={{ slug: data.slug, incidentId: item.id }}
                  className="rounded-control hover:bg-surface/70 grid gap-x-6 gap-y-0.5 px-3 py-3 transition-colors sm:grid-cols-[minmax(0,1fr)_auto]"
                >
                  <span className="min-w-0 truncate font-medium">
                    {item.title}
                  </span>
                  <span className="text-fg-muted text-caption flex items-center gap-3 tabular-nums">
                    <StatusLabel
                      kind={item.kind}
                      status={item.status}
                      impact={item.impact}
                    />
                    {dateTime(item.startsAt, zone)}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </PublicFrame>
  );
}
