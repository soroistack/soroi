import type { ProbeOutput } from "~/features/checks/server/probe";
import type { CheckState } from "~/features/monitors/states";
import type { StatusDbOrTx } from "~/platform/postgres";
import { and, asc, eq, inArray, lt, lte, not, sql } from "drizzle-orm";
import { nextState, RETRY_SECONDS } from "~/features/checks/next-state";
import { probe } from "~/features/checks/server/probe";
import { dayKey } from "~/features/history/days";
import {
  activeIncidents,
  inMaintenance,
} from "~/features/incidents/server/active";
import { check, monitor, monitorDay } from "~/features/monitors/server/schema";

const BATCH = 50;
const PARALLEL = 8;
const KEEP_CHECK_DAYS = 30;

type MonitorRow = typeof monitor.$inferSelect;

// Writes one check: the check row, the day counts and the monitor's new state.
export async function recordCheck(
  db: StatusDbOrTx,
  row: MonitorRow,
  output: ProbeOutput,
  maintenance: boolean,
  at = new Date(),
) {
  const next = nextState(
    { state: row.state as CheckState, failStreak: row.failStreak },
    output.result,
  );
  const shown = maintenance ? "maintenance" : next.state;
  const failed = output.result === "fail";
  return db.transaction(async (tx) => {
    const [updated] = await tx
      .update(monitor)
      .set({
        state: next.state,
        failStreak: next.failStreak,
        stateSince: next.state === row.state ? row.stateSince : at,
        lastCheckedAt: at,
        lastError: output.error,
        ...(failed
          ? {
              nextCheckAt: new Date(
                at.getTime() +
                  Math.min(RETRY_SECONDS, row.intervalSeconds) * 1000,
              ),
            }
          : {}),
      })
      .where(eq(monitor.id, row.id))
      .returning();
    // The monitor was deleted during the check.
    if (!updated) return null;
    await tx.insert(check).values({
      monitorId: row.id,
      checkedAt: at,
      result: output.result,
      state: shown,
      statusCode: output.statusCode,
      responseMs: output.responseMs,
      error: output.error,
    });
    const counted = failed ? 0 : output.responseMs === null ? 0 : 1;
    await tx
      .insert(monitorDay)
      .values({
        monitorId: row.id,
        day: dayKey(at),
        checks: 1,
        down: shown === "down" ? 1 : 0,
        degraded: shown === "degraded" ? 1 : 0,
        maintenance: shown === "maintenance" ? 1 : 0,
        responseMsTotal: counted ? output.responseMs! : 0,
        responses: counted,
      })
      .onConflictDoUpdate({
        target: [monitorDay.monitorId, monitorDay.day],
        set: {
          checks: sql`${monitorDay.checks} + 1`,
          down: sql`${monitorDay.down} + excluded.down`,
          degraded: sql`${monitorDay.degraded} + excluded.degraded`,
          maintenance: sql`${monitorDay.maintenance} + excluded.maintenance`,
          responseMsTotal: sql`${monitorDay.responseMsTotal} + excluded.response_ms_total`,
          responses: sql`${monitorDay.responses} + excluded.responses`,
        },
      });
    return updated;
  });
}

async function runAll<T>(
  items: T[],
  parallel: number,
  run: (item: T) => Promise<void>,
) {
  const queue = [...items];
  await Promise.all(
    Array.from({ length: Math.min(parallel, queue.length) }, async () => {
      for (let item = queue.shift(); item !== undefined; item = queue.shift()) {
        await run(item);
      }
    }),
  );
}

// Claims due monitors and checks them. The claim moves next_check_at first, so a second server skips them.
export async function runDueChecks(db: StatusDbOrTx) {
  const due = db
    .select({ id: monitor.id })
    .from(monitor)
    .where(and(not(monitor.paused), lte(monitor.nextCheckAt, sql`now()`)))
    .orderBy(asc(monitor.nextCheckAt))
    .limit(BATCH)
    .for("update", { skipLocked: true });
  const claimed = await db
    .update(monitor)
    .set({
      nextCheckAt: sql`now() + make_interval(secs => ${monitor.intervalSeconds})`,
    })
    .where(inArray(monitor.id, due))
    .returning();
  if (claimed.length === 0) return 0;
  const active = await activeIncidents(db, [
    ...new Set(claimed.map((row) => row.workspaceId)),
  ]);
  await runAll(claimed, PARALLEL, async (row) => {
    try {
      await recordCheck(db, row, await probe(row), inMaintenance(active, row));
    } catch (error) {
      console.error(`check of monitor ${row.id} failed`, error);
    }
  });
  return claimed.length;
}

// "Check now" in the app. The next scheduled check moves a full interval ahead.
export async function checkNow(db: StatusDbOrTx, row: MonitorRow) {
  const active = await activeIncidents(db, [row.workspaceId]);
  const output = await probe(row);
  await db
    .update(monitor)
    .set({
      nextCheckAt: sql`now() + make_interval(secs => ${monitor.intervalSeconds})`,
    })
    .where(eq(monitor.id, row.id));
  return recordCheck(db, row, output, inMaintenance(active, row));
}

export async function pruneChecks(db: StatusDbOrTx) {
  await db
    .delete(check)
    .where(
      lt(
        check.checkedAt,
        sql`now() - make_interval(days => ${KEEP_CHECK_DAYS})`,
      ),
    );
}
