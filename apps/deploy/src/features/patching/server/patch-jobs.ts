import type { BackgroundJob } from "~/platform/background-jobs";

// Hourly, so a runtime patch goes out within the hour that endoflife.date lists it, and an
// unattended-upgrades run shows within the hour the agent reports it.
export const patchCheckJob: BackgroundJob = {
  name: "patching.check",
  intervalMs: 60 * 60_000,
  run: async () => {
    const { db } = await import("~/platform/db");
    const { defaultSecretBox } =
      await import("~/features/databases/server/agent-commands");
    const { createEndOfLifeClient } =
      await import("~/providers/endoflife/client");
    const { runPatchCheck } =
      await import("~/features/patching/server/service");
    const endOfLife = createEndOfLifeClient();
    await runPatchCheck(db, {
      now: new Date(),
      box: await defaultSecretBox(),
      releaseLines: endOfLife.releaseLines,
    });
  },
};
