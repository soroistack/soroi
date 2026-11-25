import type { ReactNode } from "react";
import type { Range } from "~/features/stats/stats";
import { useSuspenseQuery } from "@tanstack/react-query";
import { countryName } from "~/features/stats/components/country-name";
import { useTRPC } from "~/platform/trpc-client";
import { BarList } from "~/ui/BarList";
import { buttonClasses } from "~/ui/button-classes";
import { EmptyState } from "~/ui/EmptyState";
import { formatCount } from "~/ui/format-number";
import { Icon } from "~/ui/Icon";
import { Link } from "~/ui/Link";
import { LiveDot } from "~/ui/LiveDot";
import { panel } from "~/ui/panel";
import { StatTile } from "~/ui/StatTile";
import { TrendChart } from "~/ui/TrendChart";

const rangeLabels: Record<Range, string> = { "7d": "7 days", "30d": "30 days" };

function Panel({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className={`${panel} flex flex-col gap-3 p-4 sm:p-5`}>
      <h2 className="text-sm font-semibold">{title}</h2>
      {children}
    </section>
  );
}

export function SitePage({ siteId, range }: { siteId: string; range: Range }) {
  const trpc = useTRPC();
  const { data } = useSuspenseQuery({
    ...trpc.stats.site.queryOptions({ siteId, range }),
    refetchInterval: 60_000,
  });
  const { site, stats } = data;
  const empty = stats.totals.visitors === 0;

  return (
    <div className="flex flex-col gap-6">
      <Link
        href="/"
        className="text-fg-muted hover:text-fg inline-flex w-fit items-center gap-1.5 text-sm"
      >
        <Icon name="back" className="size-3.5" />
        All apps
      </Link>
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex min-w-0 flex-col gap-1.5">
          <h1 className="font-display text-title font-medium tracking-tight">
            {site.name}
          </h1>
          <p className="text-fg-muted flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
            <a
              href={`https://${site.domain}`}
              target="_blank"
              rel="noreferrer"
              className="hover:text-fg inline-flex items-center gap-1 font-mono"
            >
              {site.domain}
              <Icon name="external" className="size-3" />
            </a>
            <span className="inline-flex items-center gap-2">
              <LiveDot live={stats.totals.live > 0} />
              {stats.totals.live} online now
            </span>
            {site.tag && <span className="text-fg-subtle">{site.tag}</span>}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <nav
            aria-label="Range"
            className="rounded-control border-line bg-surface flex border p-0.5"
          >
            {(["7d", "30d"] as const).map((r) => (
              <Link
                key={r}
                href={`/sites/${site.id}${r === "7d" ? "" : `?range=${r}`}`}
                aria-current={r === range ? "page" : undefined}
                className={`rounded-chip flex h-7 items-center px-3 text-sm transition-colors ${r === range ? "bg-raised text-fg font-medium" : "text-fg-muted hover:text-fg"}`}
              >
                {rangeLabels[r]}
              </Link>
            ))}
          </nav>
          <Link
            href={`/sites/${site.id}/settings`}
            className={buttonClasses("secondary", "sm")}
          >
            <Icon name="gear" className="size-3.5" />
            Settings
          </Link>
        </div>
      </header>

      {empty && (
        <EmptyState
          title="Waiting for the first visitor"
          icon="target"
          action={
            <Link
              href={`/sites/${site.id}/settings`}
              className={buttonClasses("primary")}
            >
              Get the script
            </Link>
          }
        >
          Put the script tag on {site.domain}. Visits show up here within a few
          seconds.
        </EmptyState>
      )}

      <section
        aria-label="Totals"
        className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3"
      >
        <StatTile
          label="Visitors"
          value={formatCount(stats.totals.visitors)}
          detail={`Last ${rangeLabels[range]}`}
        />
        <StatTile
          label="Pageviews"
          value={formatCount(stats.totals.pageviews)}
          detail={`Last ${rangeLabels[range]}`}
        />
        <StatTile
          label="Views per visit"
          value={stats.totals.viewsPerVisit.toFixed(1)}
          detail="Pages a visitor sees"
        />
      </section>

      <section className={`${panel} flex flex-col gap-4 p-4 sm:p-5`}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold">Visitors per day</h2>
          <div className="text-fg-muted flex items-center gap-4 text-xs">
            <span className="flex items-center gap-1.5">
              <span className="bg-accent h-0.5 w-4 rounded-full" />
              Visitors
            </span>
            <span className="flex items-center gap-1.5">
              <span className="border-mist w-4 border-t border-dashed" />
              Pageviews
            </span>
          </div>
        </div>
        <TrendChart
          days={stats.days}
          primary={stats.visitors}
          secondary={stats.pageviews}
        />
      </section>

      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="Top pages">
          <BarList
            items={stats.pages.map((p) => ({
              key: p.label,
              label: <span className="font-mono text-xs">{p.label}</span>,
              value: p.visitors,
              detail: `${formatCount(p.pageviews)} views`,
            }))}
          />
        </Panel>
        <Panel title="Sources">
          <BarList
            items={stats.sources.map((s) => ({
              key: s.label,
              label: s.label,
              value: s.visitors,
            }))}
          />
        </Panel>
        <Panel title="Countries">
          <BarList
            items={stats.countries.map((c) => ({
              key: c.label || "unknown",
              label: countryName(c.label),
              value: c.visitors,
            }))}
          />
        </Panel>
        <Panel title="Devices">
          <BarList
            items={stats.devices.map((d) => ({
              key: d.label || "unknown",
              label: d.label
                ? d.label[0]?.toUpperCase() + d.label.slice(1)
                : "Unknown",
              value: d.visitors,
            }))}
          />
        </Panel>
      </div>
    </div>
  );
}
