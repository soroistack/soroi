import { definePlugin } from "nitro";
import { recheckDomains } from "~/features/domains/server/service";
import { sendDueEmails } from "~/features/emails/server/sender";
import { dropOldContent } from "~/features/emails/server/service";
import { dropOldWindows } from "~/features/limits/server/quota";
import { dropOldReceived } from "~/features/received/server/service";
import {
  dropOldDeliveries,
  runDueDeliveries,
} from "~/features/webhooks/server/worker";
import { db } from "~/platform/db";

const SECOND = 1_000;
const MINUTE = 60 * SECOND;

// Runs again and again, never twice at the same time.
function every(ms: number, name: string, run: () => Promise<unknown>) {
  let running = false;
  setInterval(() => {
    if (running) return;
    running = true;
    run()
      .catch((error: unknown) => console.error(`${name} failed`, error))
      .finally(() => {
        running = false;
      });
  }, ms).unref();
}

export default definePlugin(() => {
  every(SECOND, "Sending", () => sendDueEmails(db));
  every(2 * SECOND, "Webhooks", () => runDueDeliveries(db));
  every(MINUTE, "Domain checks", () => recheckDomains(db));
  every(60 * MINUTE, "Cleaning", async () => {
    await dropOldContent(db);
    await dropOldReceived(db);
    await dropOldDeliveries(db);
    await dropOldWindows(db);
  });
});
