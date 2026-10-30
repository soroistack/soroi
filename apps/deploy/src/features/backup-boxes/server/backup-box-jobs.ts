import type { BackgroundJob } from "~/platform/background-jobs";

// Deletes the backup sub-accounts of deleted app servers once their backups expired,
// and refreshes the disk use of the backup boxes.
export const backupAccountPurgeJob: BackgroundJob = {
  name: "backup-account-purge",
  intervalMs: 60 * 60_000,
  run: async () => {
    const { db } = await import("~/platform/db");
    const { defaultBackupBoxDeps, runBackupAccountPurge } =
      await import("~/features/backup-boxes/server/service");
    await runBackupAccountPurge(db, await defaultBackupBoxDeps());
  },
};
