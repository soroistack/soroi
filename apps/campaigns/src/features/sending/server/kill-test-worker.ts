import { runSending } from "~/features/sending/server/worker";
import { db } from "~/platform/db";

// Test-only: the worker as its own process, so sending.test.ts can kill it for real.
for (;;) {
  await runSending(db);
  await new Promise((resolve) => setTimeout(resolve, 50));
}
