import { runSending } from "~/features/sending/server/worker";
import { db } from "~/platform/db";

for (;;) {
  await runSending(db);
  await new Promise((resolve) => setTimeout(resolve, 50));
}
