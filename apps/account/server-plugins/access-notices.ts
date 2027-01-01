import { definePlugin } from "nitro";

import { sendAccessNotices } from "../src/features/security/server/access-notices";
import { pool } from "../src/platform/db";
import { accountEmail } from "../src/platform/email";
import { env } from "../src/platform/env";

const TICK_MS = 60_000;

export default definePlugin(() => {
  const email = accountEmail(env);
  let running = false;
  setInterval(async () => {
    if (running) return;
    running = true;
    try {
      await sendAccessNotices(pool, email, env.BASE_URL);
    } catch (error) {
      console.error("Access notices could not be sent", error);
    } finally {
      running = false;
    }
  }, TICK_MS).unref();
});
