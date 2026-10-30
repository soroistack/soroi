import type { BackgroundJob } from "~/platform/background-jobs";

// Queues the weekly full and daily diff backups of every shared Postgres. WAL is archived
// continuously by Postgres itself, so a missed run only delays the next backup.
export const sharedPostgresBackupJob: BackgroundJob = {
  name: "shared-postgres-backups",
  intervalMs: 15 * 60_000,
  run: async () => {
    const { db } = await import("~/platform/db");
    const { queueDueBackups } =
      await import("~/features/app-databases/server/service");
    await queueDueBackups(db, new Date());
  },
};
