import { definePlugin } from "nitro";

import { sendDueAlerts } from "../src/features/alerts/server/send-alerts";
import { db } from "../src/platform/db";
import { emailReady, sendEmail } from "../src/platform/email";
import { statusDb } from "../src/platform/postgres";

const TICK_MS = 30_000;

export default definePlugin(() => {
  if (!emailReady) return;
  let running = false;
  setInterval(async () => {
    if (running) return;
    running = true;
    try {
      await sendDueAlerts(db, statusDb, sendEmail, new Date());
    } catch (error) {
      console.error("error e-mail round failed", error);
    } finally {
      running = false;
    }
  }, TICK_MS).unref();
});
