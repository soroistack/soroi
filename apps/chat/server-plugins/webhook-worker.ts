import { definePlugin } from "nitro";

import { startDeliveryWorker } from "../src/features/webhooks/server/worker";
import { db } from "../src/platform/db";

// Resends events that were due while the app was down, then polls for retries.
export default definePlugin(() => {
  startDeliveryWorker(db);
});
