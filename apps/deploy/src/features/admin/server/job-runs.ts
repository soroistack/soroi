import type { JobRun } from "~/platform/background-jobs";
import type { DbOrTx } from "~/platform/db";
import { asc } from "drizzle-orm";
import { BackgroundJobRun } from "~/features/admin/server/schema";

// Fast jobs (the action poller runs every second) would write a row each tick. One write per job
// and minute is enough for "last run" times. A failure, or a change of outcome, is written at once.
const WRITE_EVERY_MS = 60_000;
const MINUTE_MS = 60_000;

export function createJobRunRecorder(db: DbOrTx) {
  const written = new Map<string, { at: number; ok: boolean }>();
  return async (run: JobRun) => {
    const previous = written.get(run.name);
    const finishedAt = run.finishedAt.getTime();
    if (
      previous &&
      run.ok &&
      previous.ok &&
      finishedAt - previous.at < WRITE_EVERY_MS
    ) {
      return;
    }
    written.set(run.name, { at: finishedAt, ok: run.ok });
    const values = {
      lastStartedAt: run.startedAt,
      lastFinishedAt: run.finishedAt,
      lastDurationMs: Math.max(0, finishedAt - run.startedAt.getTime()),
      lastOk: run.ok,
      ...(run.ok
        ? { lastSucceededAt: run.finishedAt }
        : { lastFailedAt: run.finishedAt }),
    };
    await db
      .insert(BackgroundJobRun)
      .values({ name: run.name, ...values })
      .onConflictDoUpdate({ target: BackgroundJobRun.name, set: values });
  };
}

export function listJobRuns(db: DbOrTx) {
  return db.select().from(BackgroundJobRun).orderBy(asc(BackgroundJobRun.name));
}

// A job is overdue when its last run finished more than two intervals plus a minute ago.
export function jobsWithRuns(
  jobs: readonly { name: string; intervalMs: number }[],
  runs: readonly {
    name: string;
    lastFinishedAt: Date;
    lastDurationMs: number;
    lastOk: boolean;
    lastFailedAt: Date | null;
  }[],
  now: Date,
) {
  const byName = new Map(runs.map((run) => [run.name, run]));
  return jobs.map((job) => {
    const run = byName.get(job.name) ?? null;
    return {
      name: job.name,
      intervalMs: job.intervalMs,
      lastFinishedAt: run?.lastFinishedAt ?? null,
      lastDurationMs: run?.lastDurationMs ?? null,
      lastOk: run?.lastOk ?? null,
      lastFailedAt: run?.lastFailedAt ?? null,
      // No row yet means the job has not finished since the table exists, e.g. right after a deploy.
      overdue:
        run !== null &&
        now.getTime() - run.lastFinishedAt.getTime() >
          2 * job.intervalMs + MINUTE_MS,
    };
  });
}
