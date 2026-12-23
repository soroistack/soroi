import type { MonitorInput } from "~/features/monitors/monitor-input";
import type { Actor } from "~/platform/actor";
import type { StatusDbOrTx } from "~/platform/postgres";
import { TRPCError } from "@trpc/server";
import { and, asc, desc, eq, gte, inArray, sql } from "drizzle-orm";
import {
  addDays,
  averageMs,
  dayBars,
  dayKey,
  HISTORY_DAYS,
  uptimeSince,
} from "~/features/history/days";
import { buildSeries, SLOT_MINUTES } from "~/features/history/series";
import {
  activeIncidents,
  shownStateOf,
} from "~/features/incidents/server/active";
import { monitorInput } from "~/features/monitors/monitor-input";
import { check, monitor, monitorDay } from "~/features/monitors/server/schema";

type MonitorRow = typeof monitor.$inferSelect;

export async function requireMonitor(
  db: StatusDbOrTx,
  actor: Actor,
  id: string,
) {
  const [row] = await db
    .select()
    .from(monitor)
    .where(and(eq(monitor.id, id), eq(monitor.workspaceId, actor.workspaceId)));
  if (!row) {
    throw new TRPCError({ code: "NOT_FOUND", message: "No such monitor." });
  }
  return row;
}

export async function dayRows(
  db: StatusDbOrTx,
  monitorIds: string[],
  today: string,
) {
  if (monitorIds.length === 0) return [];
  return db
    .select()
    .from(monitorDay)
    .where(
      and(
        inArray(monitorDay.monitorId, monitorIds),
        gte(monitorDay.day, addDays(today, -HISTORY_DAYS + 1)),
      ),
    );
}

function summary(
  row: MonitorRow,
  days: Awaited<ReturnType<typeof dayRows>>,
  active: Awaited<ReturnType<typeof activeIncidents>>,
  today: string,
) {
  const own = days.filter((day) => day.monitorId === row.id);
  return {
    id: row.id,
    name: row.name,
    url: row.url,
    intervalSeconds: row.intervalSeconds,
    paused: row.paused,
    checkState: row.state,
    state: shownStateOf(active, row),
    stateSince: row.stateSince,
    lastCheckedAt: row.lastCheckedAt,
    lastError: row.lastError,
    uptime: uptimeSince(own, today, 30),
    averageMs: averageMs(own.filter((day) => day.day === today)),
    bars: dayBars(own, today),
  };
}

export type MonitorSummary = ReturnType<typeof summary>;

export async function listMonitors(
  db: StatusDbOrTx,
  actor: Actor,
  now = new Date(),
) {
  const rows = await db
    .select()
    .from(monitor)
    .where(eq(monitor.workspaceId, actor.workspaceId))
    .orderBy(asc(sql`lower(${monitor.name})`));
  const today = dayKey(now);
  const [days, active] = await Promise.all([
    dayRows(
      db,
      rows.map((row) => row.id),
      today,
    ),
    activeIncidents(db, [actor.workspaceId], now),
  ]);
  return rows.map((row) => summary(row, days, active, today));
}

export async function getMonitor(
  db: StatusDbOrTx,
  actor: Actor,
  id: string,
  now = new Date(),
) {
  const row = await requireMonitor(db, actor, id);
  const today = dayKey(now);
  const since = new Date(now.getTime() - 24 * 60 * 60_000);
  const [days, active, buckets, recent] = await Promise.all([
    dayRows(db, [row.id], today),
    activeIncidents(db, [actor.workspaceId], now),
    db
      .select({
        bucket:
          sql<Date>`date_bin(${`${SLOT_MINUTES} minutes`}::interval, ${check.checkedAt}, timestamptz '2000-01-01T00:00:00Z')`.mapWith(
            (value: string | Date) => new Date(value),
          ),
        ms: sql<
          number | null
        >`round(avg(${check.responseMs}) filter (where ${check.result} <> 'fail'))`.mapWith(
          (value: string | null) => (value === null ? null : Number(value)),
        ),
        failed:
          sql<number>`count(*) filter (where ${check.result} = 'fail')`.mapWith(
            Number,
          ),
      })
      .from(check)
      .where(and(eq(check.monitorId, row.id), gte(check.checkedAt, since)))
      .groupBy(sql`1`),
    db
      .select()
      .from(check)
      .where(eq(check.monitorId, row.id))
      .orderBy(desc(check.checkedAt))
      .limit(12),
  ]);
  return {
    ...summary(row, days, active, today),
    expectedStatus: row.expectedStatus,
    keyword: row.keyword,
    slowMs: row.slowMs,
    failStreak: row.failStreak,
    nextCheckAt: row.nextCheckAt,
    uptimes: {
      day: uptimeSince(days, today, 1),
      week: uptimeSince(days, today, 7),
      month: uptimeSince(days, today, 30),
      quarter: uptimeSince(days, today, HISTORY_DAYS),
    },
    series: buildSeries(buckets, now),
    recent: recent.map((item) => ({
      id: item.id,
      checkedAt: item.checkedAt,
      result: item.result,
      state: item.state,
      statusCode: item.statusCode,
      responseMs: item.responseMs,
      error: item.error,
    })),
  };
}

export async function createMonitor(
  db: StatusDbOrTx,
  actor: Actor,
  input: MonitorInput,
) {
  const values = monitorInput.parse(input);
  const [row] = await db
    .insert(monitor)
    .values({
      ...values,
      workspaceId: actor.workspaceId,
      createdBy: actor.userId,
    })
    .returning();
  return row!;
}

// A changed address or rule starts over: the old state may not hold for it.
export async function updateMonitor(
  db: StatusDbOrTx,
  actor: Actor,
  id: string,
  input: MonitorInput,
) {
  const before = await requireMonitor(db, actor, id);
  const values = monitorInput.parse(input);
  const rulesChanged =
    before.url !== values.url ||
    before.expectedStatus !== values.expectedStatus ||
    before.keyword !== values.keyword ||
    before.slowMs !== values.slowMs;
  const [row] = await db
    .update(monitor)
    .set({
      ...values,
      updatedAt: new Date(),
      ...(rulesChanged
        ? {
            state: "unknown",
            failStreak: 0,
            stateSince: new Date(),
            nextCheckAt: new Date(),
          }
        : {}),
    })
    .where(eq(monitor.id, before.id))
    .returning();
  return row!;
}

export async function setPaused(
  db: StatusDbOrTx,
  actor: Actor,
  id: string,
  paused: boolean,
) {
  const before = await requireMonitor(db, actor, id);
  await db
    .update(monitor)
    .set({
      paused,
      updatedAt: new Date(),
      ...(paused
        ? {}
        : {
            state: "unknown",
            failStreak: 0,
            stateSince: new Date(),
            nextCheckAt: new Date(),
          }),
    })
    .where(eq(monitor.id, before.id));
}

export async function deleteMonitor(
  db: StatusDbOrTx,
  actor: Actor,
  id: string,
) {
  const row = await requireMonitor(db, actor, id);
  await db.delete(monitor).where(eq(monitor.id, row.id));
}
