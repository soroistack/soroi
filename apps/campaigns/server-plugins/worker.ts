import { definePlugin } from "nitro";
import { runSending } from "~/features/sending/server/worker";
import { db } from "~/platform/db";

export default definePlugin(() => {
  let running = false;
  setInterval(() => {
    if (running) return;
    running = true;
    runSending(db)
      .catch((error: unknown) => console.error("Sending failed", error))
      .finally(() => {
        running = false;
      });
  }, 1_000).unref();
});
