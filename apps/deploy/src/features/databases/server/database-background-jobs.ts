import type { BackgroundJob } from "~/platform/background-jobs";
import {
  databaseJobDeps,
  deleteReplacedDatabases,
  detectStaleAgents,
  runNightlyBackups,
  runTestRestores,
} from "~/features/databases/server/database-jobs";
import { db } from "~/platform/db";

export const databaseHealthJob: BackgroundJob = {
  name: "databases.agent-health",
  intervalMs: 60 * 1000,
  run: async () => {
    await detectStaleAgents(db, new Date());
  },
};

// Starts the weekly test restore of each due database and deletes finished workers.
export const databaseTestRestoreJob: BackgroundJob = {
  name: "databases.test-restores",
  intervalMs: 10 * 60 * 1000,
  run: async () => {
    await runTestRestores(db, databaseJobDeps, new Date());
  },
};

export const databaseBackupJob: BackgroundJob = {
  name: "databases.nightly-backups",
  intervalMs: 15 * 60 * 1000,
  run: async () => {
    await runNightlyBackups(db, databaseJobDeps, new Date());
  },
};

export const databaseReaperJob: BackgroundJob = {
  name: "databases.reaper",
  intervalMs: 60 * 60 * 1000,
  run: async () => {
    await deleteReplacedDatabases(db, new Date());
  },
};
