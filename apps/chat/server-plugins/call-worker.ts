import { definePlugin } from "nitro";

import { startCallWorker } from "../src/features/calls/server/worker";
import { db } from "../src/platform/db";

export default definePlugin(() => {
  startCallWorker(db);
});
