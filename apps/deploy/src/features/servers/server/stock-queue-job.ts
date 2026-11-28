import type { BackgroundJob } from "~/platform/background-jobs";
import { runStockQueue } from "~/features/servers/server/stock-queue";
import { STOCK_CHECK_MINUTES } from "~/features/servers/stock-wait";
import { db } from "~/platform/db";

export const stockQueueJob: BackgroundJob = {
  name: "servers.stock-queue",
  intervalMs: STOCK_CHECK_MINUTES * 60_000,
  run: async () => {
    const { failed } = await runStockQueue(db);
    if (failed > 0)
      console.error(`Stock queue: ${failed} waits failed this tick`);
  },
};
