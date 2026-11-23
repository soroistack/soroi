import type { BackgroundJob } from "~/platform/background-jobs";

export const appLogsPruneJob: BackgroundJob = {
  name: "app-logs-prune",
  intervalMs: 60 * 60_000,
  run: async () => {
    const { db } = await import("~/platform/db");
    const { pruneAppLogs } = await import("~/features/app-logs/server/service");
    await pruneAppLogs(db, new Date());
  },
};
