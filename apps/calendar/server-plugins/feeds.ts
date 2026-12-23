import { definePlugin } from "nitro";

import { refreshStaleFeeds } from "../src/features/feeds/server/service";
import { db } from "../src/platform/db";

const EVERY_MS = 5 * 60_000;

// Refreshes calendars from iCal links in the background, so every app sees the same events.
export default definePlugin(() => {
  let running = false;
  const tick = async () => {
    if (running) return;
    running = true;
    try {
      await refreshStaleFeeds(db);
    } catch (error) {
      console.error("feed refresh round failed", error);
    } finally {
      running = false;
    }
  };
  setTimeout(tick, 30_000);
  setInterval(tick, EVERY_MS).unref();
});
