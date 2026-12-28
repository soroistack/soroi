import type { SQL } from "drizzle-orm";
import type { IncidentKind } from "~/features/incidents/statuses";
import type { ShownState } from "~/features/monitors/states";
import type { StatusDbOrTx } from "~/platform/postgres";
import { TRPCError } from "@trpc/server";
import { and, asc, desc, eq, gte, inArray, isNull, or } from "drizzle-orm";
import {
  dayBars,
  dayKey,
  HISTORY_DAYS,
  uptimeSince,
} from "~/features/history/days";
import {
  activeIncidents,
  shownStateOf,
} from "~/features/incidents/server/active";
import {
  incident,
  incidentMonitor,
  incidentUpdate,
} from "~/features/incidents/server/schema";
import { currentStatus, isActive } from "~/features/incidents/statuses";
import { memberRole } from "~/features/members/server/members";
import { monitor } from "~/features/monitors/server/schema";
import { dayRows } from "~/features/monitors/server/service";
import { summaryOf } from "~/features/monitors/states";
import { page, pageMonitor } from "~/features/pages/server/schema";

const PAST_DAYS = 14;

const notFound = () =>
  new TRPCError({ code: "NOT_FOUND", message: "No such status page." });

// Unpublished pages show only to members of their workspace, as a preview.
async function visiblePage(
  db: StatusDbOrTx,
  slug: string,
  viewerId: string | null,
) {
  const [row] = await db.select().from(page).where(eq(page.slug, slug));
  if (!row) throw notFound();
  if (!row.published) {
    if (!viewerId || !(await memberRole(db, row.workspaceId, viewerId)))
      throw notFound();
  }
  return row;
}

async function pageItems(db: StatusDbOrTx, pageId: string) {
  return db
    .select({
      monitorId: monitor.id,
      workspaceId: monitor.workspaceId,
      label: pageMonitor.label,
      name: monitor.name,
      state: monitor.state,
      paused: monitor.paused,
    })
    .from(pageMonitor)
    .innerJoin(monitor, eq(monitor.id, pageMonitor.monitorId))
    .where(eq(pageMonitor.pageId, pageId))
    .orderBy(asc(pageMonitor.position));
}

type Item = Awaited<ReturnType<typeof pageItems>>[number];

// The incidents a page shows: those that touch one of its monitors, and those without monitors.
async function scopedIncidents(
  db: StatusDbOrTx,
  workspaceId: string,
  items: Item[],
  where: SQL | undefined,
) {
  const rows = await db
    .select()
    .from(incident)
    .where(and(eq(incident.workspaceId, workspaceId), where))
    .orderBy(desc(incident.startsAt))
    .limit(100);
  if (rows.length === 0) return [];
  const ids = rows.map((row) => row.id);
  const [links, updates] = await Promise.all([
    db
      .select()
      .from(incidentMonitor)
      .where(inArray(incidentMonitor.incidentId, ids)),
    db
      .select({
        incidentId: incidentUpdate.incidentId,
        id: incidentUpdate.id,
        status: incidentUpdate.status,
        body: incidentUpdate.body,
        createdAt: incidentUpdate.createdAt,
      })
      .from(incidentUpdate)
      .where(inArray(incidentUpdate.incidentId, ids))
      .orderBy(desc(incidentUpdate.createdAt)),
  ]);
  const labels = new Map(
    items.map((item) => [item.monitorId, item.label || item.name]),
  );
  return rows.flatMap((row) => {
    const linked = links.filter((link) => link.incidentId === row.id);
    const shown = linked.flatMap((link) => labels.get(link.monitorId) ?? []);
    if (linked.length > 0 && shown.length === 0) return [];
    return [
      {
        row,
        affected: shown,
        updates: updates
          .filter((update) => update.incidentId === row.id)
          .map((update) => ({
            id: update.id,
            status: update.status,
            body: update.body,
            createdAt: update.createdAt,
          })),
      },
    ];
  });
}

function incidentView(
  item: Awaited<ReturnType<typeof scopedIncidents>>[number],
  now: Date,
) {
  return {
    id: item.row.id,
    kind: item.row.kind as IncidentKind,
    title: item.row.title,
    impact: item.row.impact,
    status: currentStatus(item.row, now),
    startsAt: item.row.startsAt,
    endsAt: item.row.endsAt,
    resolvedAt: item.row.resolvedAt,
    hasPostmortem: item.row.postmortem !== null,
    affected: item.affected,
    updates: item.updates,
  };
}

export type PublicIncident = ReturnType<typeof incidentView>;

export async function publicPage(
  db: StatusDbOrTx,
  slug: string,
  viewerId: string | null,
  now = new Date(),
) {
  const row = await visiblePage(db, slug, viewerId);
  const items = await pageItems(db, row.id);
  const today = dayKey(now);
  const since = new Date(now.getTime() - PAST_DAYS * 24 * 60 * 60_000);
  const [days, active, incidents] = await Promise.all([
    dayRows(
      db,
      items.map((item) => item.monitorId),
      today,
    ),
    activeIncidents(db, [row.workspaceId], now),
    scopedIncidents(
      db,
      row.workspaceId,
      items,
      or(
        isNull(incident.resolvedAt),
        gte(incident.resolvedAt, since),
        gte(incident.startsAt, since),
      ),
    ),
  ]);
  const monitors = items.map((item) => {
    const own = days.filter((day) => day.monitorId === item.monitorId);
    return {
      id: item.monitorId,
      label: item.label || item.name,
      state: shownStateOf(active, { ...item, id: item.monitorId }),
      uptime: uptimeSince(own, today, HISTORY_DAYS),
      bars: dayBars(own, today),
    };
  });
  const views = incidents.map((item) => incidentView(item, now));
  const open = views.filter((item) => isActive(item, now));
  // An open incident without monitors on this page still sets the headline.
  const generalImpacts = open
    .filter((item) => item.kind === "incident" && item.affected.length === 0)
    .map((item) => item.impact as ShownState);
  return {
    title: row.title,
    slug: row.slug,
    preview: !row.published,
    summary: summaryOf([
      ...monitors.map((item) => item.state),
      ...generalImpacts,
    ]),
    monitors,
    open,
    upcoming: views
      .filter(
        (item) => item.kind === "maintenance" && item.status === "scheduled",
      )
      .sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime()),
    past: views.filter(
      (item) =>
        !isActive(item, now) &&
        !(item.kind === "maintenance" && item.status === "scheduled"),
    ),
  };
}

export async function publicIncident(
  db: StatusDbOrTx,
  slug: string,
  incidentId: string,
  viewerId: string | null,
  now = new Date(),
) {
  const row = await visiblePage(db, slug, viewerId);
  const items = await pageItems(db, row.id);
  const [found] = await scopedIncidents(
    db,
    row.workspaceId,
    items,
    eq(incident.id, incidentId),
  );
  if (!found)
    throw new TRPCError({ code: "NOT_FOUND", message: "No such incident." });
  return {
    page: { title: row.title, slug: row.slug, preview: !row.published },
    incident: {
      ...incidentView(found, now),
      postmortem: found.row.postmortem,
      postmortemAt: found.row.postmortemAt,
    },
  };
}

// The embed badge shows only published pages.
export async function badgeSummary(db: StatusDbOrTx, slug: string) {
  const [row] = await db
    .select({ published: page.published })
    .from(page)
    .where(eq(page.slug, slug));
  if (!row?.published) return null;
  return (await publicPage(db, slug, null)).summary;
}
