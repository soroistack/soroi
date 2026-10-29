import type { BackgroundJob } from "~/platform/background-jobs";
import { powerOffUnpaidServers } from "~/features/servers/server/unpaid-power-off";
import { db } from "~/platform/db";

export const unpaidPowerOffJob: BackgroundJob = {
  name: "servers.unpaid-power-off",
  intervalMs: 5 * 60_000,
  run: async () => {
    const { failed } = await powerOffUnpaidServers(db);
    if (failed.length > 0) {
      console.error(`Unpaid power-off failed for servers ${failed.join(", ")}`);
    }
  },
};
