import type { Db } from "~/platform/db";
import { refreshOpenCalls } from "~/features/calls/server/service";

const POLL_MS = 5_000;

// One loop per process. It lives on globalThis, so dev reloads keep one.
const store = globalThis as { chatCallLoop?: NodeJS.Timeout };

/** Keeps the cards of running calls current. */
export function startCallWorker(db: Db) {
  if (store.chatCallLoop) return;
  let running = false;
  store.chatCallLoop = setInterval(() => {
    if (running) return;
    running = true;
    refreshOpenCalls(db)
      .catch((error: unknown) =>
        console.error("Could not update the calls", error),
      )
      .finally(() => {
        running = false;
      });
  }, POLL_MS);
  store.chatCallLoop.unref();
}
