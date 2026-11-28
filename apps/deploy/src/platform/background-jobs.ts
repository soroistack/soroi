import type { PoolClient } from "pg";
import pg from "pg";
import { env } from "~/platform/env";

export interface BackgroundJob {
  name: string;
  intervalMs: number;
  run: () => Promise<void>;
}

export interface JobRun {
  name: string;
  startedAt: Date;
  finishedAt: Date;
  ok: boolean;
}

// Stable 32-bit key per job name, for pg_try_advisory_lock.
function lockKey(name: string) {
  let hash = 0;
  for (const char of name)
    hash = (Math.imul(hash, 31) + char.charCodeAt(0)) | 0;
  return hash;
}

// Runs each job on its interval. A Postgres advisory lock makes sure only one Dokkr process runs a given job.
// onRun gets every finished run, e.g. to show last-run times to the superadmin. Its errors are only logged.
export function startBackgroundJobs(
  jobs: BackgroundJob[],
  options: { onRun?: (run: JobRun) => Promise<void> } = {},
) {
  // Locks use their own connections. A job keeps its lock connection for the whole run and queries the
  // shared pool, so a shared pool deadlocks when more jobs start at once than it has connections.
  const lockPool = new pg.Pool({
    connectionString: env.POSTGRES_URL,
    max: jobs.length,
  });
  const timers = jobs.map((job) => {
    let running = false;
    const tick = async () => {
      if (running) return;
      running = true;
      // A failed connect is caught too: an unhandled rejection would stop the whole process.
      let client: PoolClient | null = null;
      try {
        client = await lockPool.connect();
        const { rows } = await client.query<{ locked: boolean }>(
          "select pg_try_advisory_lock($1) as locked",
          [lockKey(job.name)],
        );
        if (!rows[0]?.locked) return;
        const startedAt = new Date();
        let ok = false;
        try {
          await job.run();
          ok = true;
        } finally {
          await options
            .onRun?.({ name: job.name, startedAt, finishedAt: new Date(), ok })
            .catch((error: unknown) => {
              console.error(`Recording job "${job.name}" failed`, error);
            });
          await client.query("select pg_advisory_unlock($1)", [
            lockKey(job.name),
          ]);
        }
      } catch (error) {
        console.error(`Background job "${job.name}" failed`, error);
      } finally {
        client?.release();
        running = false;
      }
    };
    return setInterval(() => void tick(), job.intervalMs);
  });

  return () => {
    timers.forEach(clearInterval);
    void lockPool.end();
  };
}
