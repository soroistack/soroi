import type { BackgroundJob } from "~/platform/background-jobs";
import { STOCK_CHECK_MINUTES } from "~/features/servers/stock-wait";

export const stockHistoryJob: BackgroundJob = {
  name: "servers.stock-history",
  intervalMs: STOCK_CHECK_MINUTES * 60_000,
  run: async () => {
    const { recordCurrentStock } =
      await import("~/features/servers/server/stock-history");
    const { db } = await import("~/platform/db");
    await recordCurrentStock(db);
  },
};
