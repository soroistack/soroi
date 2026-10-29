import type { BackgroundJob } from "~/platform/background-jobs";
import { syncSnapshots } from "~/features/snapshots/server/snapshot-sync";
import { db } from "~/platform/db";

// Snapshots take minutes. Billing starts when this job sees the finished size, backdated to creation.
export const snapshotSyncJob: BackgroundJob = {
  name: "snapshots.sync",
  intervalMs: 5 * 60 * 1000,
  run: async () => {
    await syncSnapshots(db);
  },
};
