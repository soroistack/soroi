import type { ChartMode, Sort } from "~/features/stats/stats";
import { useSuspenseQuery } from "@tanstack/react-query";
import {
  CompareChart,
  seriesColor,
} from "~/features/stats/components/CompareChart";
import { overviewHref } from "~/features/stats/components/overview-href";
import { OverviewTable } from "~/features/stats/components/OverviewTable";
import { sortRows, tagsOf, totalsOf } from "~/features/stats/stats";
import { useTRPC } from "~/platform/trpc-client";
import { buttonClasses } from "~/ui/button-classes";
import { Delta } from "~/ui/Delta";
import { EmptyState } from "~/ui/EmptyState";
import { formatCount } from "~/ui/format-number";
import { Icon } from "~/ui/Icon";
import { Link } from "~/ui/Link";
import { LiveDot } from "~/ui/LiveDot";
import { StatTile } from "~/ui/StatTile";

const sorts: { value: Sort; label: string }[] = [
  { value: "visitors", label: "Visitors" },
  { value: "change", label: "Change" },
  { value: "name", label: "Name" },
];

const chip =
  "flex h-8 items-center rounded-control border px-3 text-sm transition-colors";
const chipOn = "border-accent/45 bg-accent/12 text-fg";
const chipOff =
  "border-line text-fg-muted hover:border-line-strong hover:text-fg";

export function OverviewPage({
  sort,
  tag,
  chart,
}: {
  sort: Sort;
  tag: string;
  chart: ChartMode;
}) {
  const trpc = useTRPC();
  // The live dots and today's counts refresh every minute while the page is open.
  const { data } = useSuspenseQuery({
    ...trpc.stats.overview.queryOptions(),
    refetchInterval: 60_000,
  });

  if (data.rows.length === 0) {
    return (
      <div className="mx-auto max-w-xl pt-10">
        <EmptyState
          title="No apps yet"
          icon="chart"
          action={
            <Link href="/sites/new" className={buttonClasses("primary")}>
              <Icon name="plus" className="size-4" />
              Add your first app
            </Link>
          }
        >
          Add an app, put one script tag on it, and its visitors show up here
          next to all your other apps.
        </EmptyState>
      </div>
    );
  }

  // Colors follow the app name, so an app keeps its color when the list is sorted or filtered.
  const byName = [...data.rows].sort((a, b) => a.name.localeCompare(b.name));
  const colors = new Map(byName.map((row, i) => [row.id, seriesColor(i)]));
  const colorOf = (id: string) => colors.get(id) ?? seriesColor(0);

  const tags = tagsOf(data.rows);
  const visible = tag ? data.rows.filter((r) => r.tag === tag) : data.rows;
  const rows = sortRows(visible, sort);
  const totals = totalsOf(visible);
  const movers = visible.filter((r) => r.mover).length;
  const href = (next: Partial<{ sort: Sort; tag: string; chart: ChartMode }>) =>
    overviewHref({ sort, tag, chart, ...next });

  return (
    <div className="flex flex-col gap-8">
      <header className="flex flex-col gap-2">
        <h1 className="font-display text-title font-medium tracking-tight">
          {tag || "All apps"}
        </h1>
        <p className="text-fg-muted flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
          <span>
            {visible.length} {visible.length === 1 ? "app" : "apps"}
          </span>
          <span aria-hidden>·</span>
          <span className="inline-flex items-center gap-2">
            <LiveDot live={totals.live > 0} />
            {totals.live} online now
          </span>
          {movers > 0 && (
            <>
              <span aria-hidden>·</span>
              <span>
                {movers} {movers === 1 ? "app" : "apps"} moved a lot this week
              </span>
            </>
          )}
        </p>
      </header>

      <section
        aria-label="Totals"
        className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3"
      >
        <StatTile
          label="Visitors today"
          value={formatCount(totals.today)}
          detail="Since 00:00 UTC"
        />
        <StatTile
          label="Visitors, 7 days"
          value={formatCount(totals.current)}
          detail={
            <span className="flex items-center gap-1.5">
              <Delta change={totals.change} /> vs last week
            </span>
          }
        />
        <StatTile
          label="Online now"
          value={formatCount(totals.live)}
          detail="Last 5 minutes"
        />
      </section>

      <nav aria-label="Tags" className="-mb-4 flex flex-wrap gap-2">
        {tags.length > 0 && (
          <>
            <Link
              href={href({ tag: "" })}
              aria-current={tag ? undefined : "page"}
              className={`${chip} ${tag ? chipOff : chipOn}`}
            >
              All
            </Link>
            {tags.map((t) => (
              <Link
                key={t}
                href={href({ tag: t })}
                aria-current={t === tag ? "page" : undefined}
                className={`${chip} ${t === tag ? chipOn : chipOff}`}
              >
                {t}
              </Link>
            ))}
          </>
        )}
      </nav>

      <CompareChart
        rows={rows}
        days={data.days}
        mode={chart}
        colorOf={colorOf}
        modeHref={(mode) => href({ chart: mode })}
      />

      <section aria-label="Apps" className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-sm font-semibold">Apps</h2>
          <nav
            aria-label="Sort"
            className="rounded-control border-line bg-surface flex border p-0.5"
          >
            {sorts.map((s) => (
              <Link
                key={s.value}
                href={href({ sort: s.value })}
                aria-current={s.value === sort ? "page" : undefined}
                className={`rounded-chip flex h-7 items-center px-3 text-sm transition-colors ${s.value === sort ? "bg-raised text-fg font-medium" : "text-fg-muted hover:text-fg"}`}
              >
                {s.label}
              </Link>
            ))}
          </nav>
        </div>
        <OverviewTable rows={rows} totals={totals} colorOf={colorOf} />
      </section>
    </div>
  );
}
