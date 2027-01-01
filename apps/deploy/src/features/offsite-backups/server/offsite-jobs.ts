import type { BackgroundJob } from "~/platform/background-jobs";

// Every 15 minutes: fail copies that never got an answer, then queue tonight's copies once the
// night window opens. Each database and each app folder is copied once a night; a rerun queues
// nothing new.
export const offsiteCopiesJob: BackgroundJob = {
  name: "offsite-copies",
  intervalMs: 15 * 60_000,
  run: async () => {
    const service = await import("~/features/offsite-backups/server/service");
    const config = await service.offsiteConfigFromEnv();
    if (!config) return;
    const { db } = await import("~/platform/db");
    const { env } = await import("~/platform/env");
    const { dokkrCopyDeps } =
      await import("~/features/offsite-backups/server/dokkr-database-copy");
    const now = new Date();
    await service.failStaleCopies(db, now);
    await service.failStaleDataCopies(db, now);
    try {
      await service.queueNightlyCopies(db, { config, now });
      await service.queueNightlyDataCopies(db, { config, now });
      await service.copyDokkrDatabase(
        db,
        { config, now },
        dokkrCopyDeps(env.POSTGRES_URL),
      );
    } finally {
      await service.reportFailedCopies(db, now);
    }
  },
};
