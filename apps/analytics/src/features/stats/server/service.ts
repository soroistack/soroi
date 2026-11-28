import type { SQL } from "drizzle-orm";
import type { Site } from "~/features/sites/server/service";
import type { OverviewRow, Range } from "~/features/stats/stats";
import { and, desc, eq, gte, inArray, sql } from "drizzle-orm";
import { event } from "~/features/ingest/server/schema";
import { listSites } from "~/features/sites/server/service";
import {
  dayKeys,
  fillDays,
  LIVE_MINUTES,
  ranges,
  startOfDay,
  summarizeTrend,
  TREND_DAYS,
} from "~/features/stats/stats";
import { db } from "~/platform/db";

const day = sql<string>`to_char(${event.at}, 'YYYY-MM-DD')`;
const visitors = sql<number>`count(distinct ${event.visitorId})::int`;

// Visitor ids change every day, so the daily counts add up to the unique visitors of a range.
async function dailyVisitors(siteIds: string[], from: Date) {
  return db
    .select({ siteId: event.siteId, day, visitors })
    .from(event)
    .where(and(inArray(event.siteId, siteIds), gte(event.at, from)))
    .groupBy(event.siteId, day);
}

export async function overview(ownerId: string, now = new Date()) {
  const sites = await listSites(ownerId);
  const days = dayKeys(now, TREND_DAYS);
  if (sites.length === 0) return { rows: [], days };
  const ids = sites.map((s) => s.id);
  const liveFrom = new Date(now.getTime() - LIVE_MINUTES * 60_000);

  const [daily, live] = await Promise.all([
    dailyVisitors(ids, startOfDay(days[0] ?? "")),
    db
      .select({ siteId: event.siteId, visitors })
      .from(event)
      .where(and(inArray(event.siteId, ids), gte(event.at, liveFrom)))
      .groupBy(event.siteId),
  ]);

  const rows: OverviewRow[] = sites.map((s) => {
    const counts = new Map(
      daily.filter((d) => d.siteId === s.id).map((d) => [d.day, d.visitors]),
    );
    const series = fillDays(days, counts);
    return {
      id: s.id,
      name: s.name,
      domain: s.domain,
      tag: s.tag,
      live: live.find((l) => l.siteId === s.id)?.visitors ?? 0,
      daily: series,
      ...summarizeTrend(series),
    };
  });
  return { rows, days };
}

function breakdown(
  siteId: string,
  from: Date,
  label: SQL<string>,
  extra?: SQL,
  limit = 8,
) {
  return db
    .select({ label, visitors })
    .from(event)
    .where(and(eq(event.siteId, siteId), gte(event.at, from), extra))
    .groupBy(label)
    .orderBy(desc(visitors))
    .limit(limit);
}

export async function siteStats(site: Site, range: Range, now = new Date()) {
  const days = dayKeys(now, ranges[range]);
  const from = startOfDay(days[0] ?? "");
  const inRange = and(eq(event.siteId, site.id), gte(event.at, from));
  const pageviews = sql<number>`count(*) filter (where ${event.name} = 'pageview')::int`;

  const [series, live, pages, sources, countries, devices] = await Promise.all([
    db
      .select({ day, visitors, pageviews })
      .from(event)
      .where(inRange)
      .groupBy(day),
    db
      .select({ visitors })
      .from(event)
      .where(
        and(
          eq(event.siteId, site.id),
          gte(event.at, new Date(now.getTime() - LIVE_MINUTES * 60_000)),
        ),
      ),
    db
      .select({ label: event.path, visitors, pageviews })
      .from(event)
      .where(and(inRange, eq(event.name, "pageview")))
      .groupBy(event.path)
      .orderBy(desc(visitors))
      .limit(8),
    breakdown(
      site.id,
      from,
      sql<string>`coalesce(nullif(${event.utmSource}, ''), nullif(${event.referrerHost}, ''), 'Direct')`,
      eq(event.entry, true),
    ),
    breakdown(site.id, from, sql<string>`${event.country}`),
    breakdown(site.id, from, sql<string>`${event.device}`, undefined, 3),
  ]);

  const byDay = new Map(series.map((s) => [s.day, s]));
  const visitorSeries = days.map((d) => byDay.get(d)?.visitors ?? 0);
  const pageviewSeries = days.map((d) => byDay.get(d)?.pageviews ?? 0);
  const totalVisitors = visitorSeries.reduce((a, b) => a + b, 0);
  const totalPageviews = pageviewSeries.reduce((a, b) => a + b, 0);

  return {
    days,
    visitors: visitorSeries,
    pageviews: pageviewSeries,
    totals: {
      visitors: totalVisitors,
      pageviews: totalPageviews,
      viewsPerVisit: totalVisitors ? totalPageviews / totalVisitors : 0,
      live: live[0]?.visitors ?? 0,
    },
    pages,
    sources,
    countries,
    devices,
  };
}
