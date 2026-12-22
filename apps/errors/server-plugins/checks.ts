import { definePlugin } from "nitro";

import {
  pruneChecks,
  runDueChecks,
} from "../src/features/checks/server/runner";
import { statusDb } from "../src/platform/postgres";

const TICK_MS = 10_000;
const PRUNE_MS = 60 * 60_000;

// Runs the uptime checks in the app's own process. Each tick checks the monitors that are due.
export default definePlugin(() => {
  let running = false;
  let prunedAt = 0;
  const tick = async () => {
    if (running) return;
    running = true;
    try {
      await runDueChecks(statusDb);
      if (Date.now() - prunedAt > PRUNE_MS) {
        prunedAt = Date.now();
        await pruneChecks(statusDb);
      }
    } catch (error) {
      console.error("check round failed", error);
    } finally {
      running = false;
    }
  };
  setTimeout(tick, 5_000);
  setInterval(tick, TICK_MS).unref();
});
