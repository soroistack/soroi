import { definePlugin } from "nitro";

import { startBridgeWorker } from "../src/features/bridges/server/jobs";
import { db } from "../src/platform/db";

// Sends messages that were waiting while the app was down, then polls for retries.
export default definePlugin(() => {
  startBridgeWorker(db);
});
